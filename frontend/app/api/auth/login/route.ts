import { NextResponse } from "next/server";
import { DECOY_PASSWORD_HASH, verifyPassword } from "@/lib/auth/password";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  createSessionPayload,
  signSession,
  toPublicUser,
} from "@/lib/auth/session";
import {
  MAX_PASSWORD_LENGTH,
  MAX_USERNAME_LENGTH,
  findUser,
  loadAuthConfig,
} from "@/lib/auth/users";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WINDOW_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 10;

/**
 * Best-effort throttle. Serverless instances are not shared, so this slows a
 * single client down but is not a substitute for an edge rate limiter.
 */
const attempts = new Map<string, { count: number; resetAt: number }>();

function throttled(key: string, nowMs: number): boolean {
  const record = attempts.get(key);
  if (!record || record.resetAt <= nowMs) {
    attempts.set(key, { count: 1, resetAt: nowMs + WINDOW_MS });
    return false;
  }
  record.count += 1;
  return record.count > MAX_ATTEMPTS;
}

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for") ?? "";
  return forwarded.split(",")[0]?.trim() || "unknown";
}

interface Credentials {
  username: string;
  password: string;
}

function readCredentials(body: unknown): Credentials | null {
  if (!body || typeof body !== "object") return null;
  const candidate = body as Record<string, unknown>;
  const { username, password } = candidate;
  if (typeof username !== "string" || typeof password !== "string") return null;
  if (username.trim().length === 0 || password.length === 0) return null;
  if (username.length > MAX_USERNAME_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    return null;
  }
  return { username: username.trim(), password };
}

export async function POST(request: Request) {
  const config = loadAuthConfig();
  if (!config.configured || !config.secret) {
    return NextResponse.json(
      {
        error:
          "Sign-in is not configured on this deployment. Set SETU360_SESSION_SECRET and SETU360_USERS.",
      },
      { status: 503 },
    );
  }

  if (throttled(clientKey(request), Date.now())) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Try again in a few minutes." },
      { status: 429 },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    payload = null;
  }

  const credentials = readCredentials(payload);
  if (!credentials) {
    return NextResponse.json(
      { error: "Enter both a username and a password." },
      { status: 400 },
    );
  }

  const user = findUser(config.users, credentials.username);
  // Unknown usernames still pay the hashing cost, so responses stay comparable.
  const valid = await verifyPassword(
    credentials.password,
    user?.passwordHash ?? DECOY_PASSWORD_HASH,
  );

  if (!user || !valid) {
    return NextResponse.json(
      { error: "Invalid username or password." },
      { status: 401 },
    );
  }

  const session = createSessionPayload(user);
  const token = await signSession(session, config.secret);
  const response = NextResponse.json({ user: toPublicUser(session) });
  response.cookies.set({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return response;
}
