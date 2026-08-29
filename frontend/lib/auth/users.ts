import { isEncodedPasswordHash } from "./password";
import { isUsableSecret } from "./session";

/**
 * Accounts come from the private `SETU360_USERS` environment variable, a JSON
 * array of records. Passwords are never stored, only PBKDF2 hashes.
 *
 * [{ "username": "admin", "displayName": "Team VisionX",
 *    "role": "State Administrator", "passwordHash": "pbkdf2$sha256$..." }]
 */
export interface AuthUser {
  readonly username: string;
  readonly displayName: string;
  readonly role: string;
  readonly passwordHash: string;
  /** Municipality a ULB-scoped account is limited to, e.g. "mh-pmc". */
  readonly municipalityId?: string;
}

export const MAX_USERNAME_LENGTH = 120;
export const MAX_PASSWORD_LENGTH = 200;

function isAuthUser(value: unknown): value is AuthUser {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.username === "string" &&
    candidate.username.trim().length > 0 &&
    typeof candidate.displayName === "string" &&
    typeof candidate.role === "string" &&
    typeof candidate.passwordHash === "string" &&
    isEncodedPasswordHash(candidate.passwordHash)
  );
}

/** Malformed records are dropped so a typo cannot create a passwordless account. */
export function parseUsers(raw: string | undefined): readonly AuthUser[] {
  if (!raw || raw.trim().length === 0) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isAuthUser).map((user) => ({
      username: user.username.trim(),
      displayName: user.displayName.trim() || user.username.trim(),
      role: user.role.trim() || "User",
      passwordHash: user.passwordHash,
      ...(typeof user.municipalityId === "string" && user.municipalityId.trim().length > 0
        ? { municipalityId: user.municipalityId.trim() }
        : {}),
    }));
  } catch {
    return [];
  }
}

export function findUser(
  users: readonly AuthUser[],
  username: string,
): AuthUser | undefined {
  const needle = username.trim().toLowerCase();
  return users.find((user) => user.username.toLowerCase() === needle);
}

export interface AuthEnvironment {
  readonly [name: string]: string | undefined;
  readonly SETU360_SESSION_SECRET?: string;
  readonly SETU360_USERS?: string;
}

export interface AuthConfig {
  readonly configured: boolean;
  readonly secret?: string;
  readonly users: readonly AuthUser[];
}

/** Sign-in is only offered when both a usable secret and one account exist. */
export function loadAuthConfig(
  environment: AuthEnvironment = process.env,
): AuthConfig {
  const secret = environment.SETU360_SESSION_SECRET;
  const users = parseUsers(environment.SETU360_USERS);
  if (!isUsableSecret(secret) || users.length === 0) {
    return { configured: false, users };
  }
  return { configured: true, secret: secret.trim(), users };
}
