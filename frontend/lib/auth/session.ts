/**
 * Stateless sessions: an HMAC-SHA256 signed payload carried in an HttpOnly
 * cookie. No server-side store is needed, which suits the serverless runtime.
 */

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const SESSION_COOKIE = "setu360_session";
export const SESSION_TTL_SECONDS = 8 * 60 * 60;
export const MIN_SECRET_LENGTH = 32;

export interface SessionPayload {
  /** Username the session was issued to. */
  readonly sub: string;
  readonly name: string;
  readonly role: string;
  /** Municipality a ULB-scoped account is limited to. Absent for state-wide roles. */
  readonly scope?: string;
  /** Issued-at and expiry, both in seconds since the epoch. */
  readonly iat: number;
  readonly exp: number;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, "="));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function signingKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export function isUsableSecret(secret: string | undefined): secret is string {
  return typeof secret === "string" && secret.trim().length >= MIN_SECRET_LENGTH;
}

export function createSessionPayload(
  user: {
    username: string;
    displayName: string;
    role: string;
    municipalityId?: string;
  },
  nowMs: number = Date.now(),
  ttlSeconds: number = SESSION_TTL_SECONDS,
): SessionPayload {
  const issuedAt = Math.floor(nowMs / 1000);
  return {
    sub: user.username,
    name: user.displayName,
    role: user.role,
    ...(user.municipalityId ? { scope: user.municipalityId } : {}),
    iat: issuedAt,
    exp: issuedAt + ttlSeconds,
  };
}

export async function signSession(
  payload: SessionPayload,
  secret: string,
): Promise<string> {
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign(
    "HMAC",
    await signingKey(secret),
    encoder.encode(body),
  );
  return `${body}.${toBase64Url(new Uint8Array(signature))}`;
}

function isSessionPayload(value: unknown): value is SessionPayload {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.sub === "string" &&
    typeof candidate.name === "string" &&
    typeof candidate.role === "string" &&
    (candidate.scope === undefined || typeof candidate.scope === "string") &&
    typeof candidate.iat === "number" &&
    typeof candidate.exp === "number"
  );
}

/** Returns null for any tampered, malformed or expired token. */
export async function verifySession(
  token: string | undefined,
  secret: string | undefined,
  nowMs: number = Date.now(),
): Promise<SessionPayload | null> {
  if (!token || !isUsableSecret(secret)) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;

  try {
    const valid = await crypto.subtle.verify(
      "HMAC",
      await signingKey(secret),
      fromBase64Url(signature) as BufferSource,
      encoder.encode(body),
    );
    if (!valid) return null;

    const payload: unknown = JSON.parse(decoder.decode(fromBase64Url(body)));
    if (!isSessionPayload(payload)) return null;
    if (payload.exp * 1000 <= nowMs) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Client-safe view of a session; never includes timing internals or secrets. */
export interface PublicSessionUser {
  readonly username: string;
  readonly displayName: string;
  readonly role: string;
  readonly municipalityId?: string;
}

export function toPublicUser(payload: SessionPayload): PublicSessionUser {
  return {
    username: payload.sub,
    displayName: payload.name,
    role: payload.role,
    ...(payload.scope ? { municipalityId: payload.scope } : {}),
  };
}
