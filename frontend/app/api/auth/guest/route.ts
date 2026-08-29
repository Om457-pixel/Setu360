import { NextResponse } from "next/server";
import { isReadOnlyGuest, permissionsFor } from "@/lib/auth/roles";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  createSessionPayload,
  signSession,
  toPublicUser,
} from "@/lib/auth/session";
import { findUser, loadAuthConfig } from "@/lib/auth/users";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_GUEST_USERNAME = "guest.demo";
/** Guest sessions are short: long enough to explore, not to sit open for a day. */
const GUEST_TTL_SECONDS = 2 * 60 * 60;

/**
 * Issues a read-only session for the configured guest account without a
 * password, so no credential ever reaches the browser bundle. The account is
 * only accepted if its permissions are genuinely read-only.
 */
export async function POST() {
  const config = loadAuthConfig();
  if (!config.configured || !config.secret) {
    return NextResponse.json(
      { error: "Sign-in is not configured on this deployment." },
      { status: 503 },
    );
  }

  const username = process.env.SETU360_GUEST_USERNAME ?? DEFAULT_GUEST_USERNAME;
  const guest = findUser(config.users, username);
  if (!guest) {
    return NextResponse.json(
      { error: "Guest access is not enabled on this deployment." },
      { status: 404 },
    );
  }

  const permissions = permissionsFor(guest.role, guest.municipalityId);
  if (!isReadOnlyGuest(permissions)) {
    // Fail closed: never hand out a session that could write.
    return NextResponse.json(
      { error: "The configured guest account is not read-only." },
      { status: 409 },
    );
  }

  const session = createSessionPayload(guest, Date.now(), GUEST_TTL_SECONDS);
  const token = await signSession(session, config.secret);
  const response = NextResponse.json({
    user: toPublicUser(session),
    permissions,
    expiresInSeconds: Math.min(GUEST_TTL_SECONDS, SESSION_TTL_SECONDS),
  });
  response.cookies.set({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: GUEST_TTL_SECONDS,
  });
  return response;
}
