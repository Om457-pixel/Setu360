/**
 * Password hashing with PBKDF2-HMAC-SHA256 through Web Crypto, so the same code
 * runs in the Node.js route handlers and in Edge middleware.
 *
 * Encoded form: `pbkdf2$sha256$<iterations>$<saltBase64>$<hashBase64>`
 */

const encoder = new TextEncoder();

/** OWASP-aligned work factor for PBKDF2-HMAC-SHA256. */
export const DEFAULT_ITERATIONS = 210_000;
const KEY_LENGTH_BITS = 256;
const SALT_BYTES = 16;

/** Used for unknown usernames so login timing does not leak account existence. */
export const DECOY_PASSWORD_HASH =
  "pbkdf2$sha256$210000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function derive(
  password: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    key,
    KEY_LENGTH_BITS,
  );
  return new Uint8Array(bits);
}

/** Constant-time comparison; length differences are reported without early exit. */
function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  const length = Math.max(left.length, right.length);
  let difference = left.length ^ right.length;
  for (let index = 0; index < length; index += 1) {
    difference |= (left[index] ?? 0) ^ (right[index] ?? 0);
  }
  return difference === 0;
}

export async function hashPassword(
  password: string,
  iterations: number = DEFAULT_ITERATIONS,
): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await derive(password, salt, iterations);
  return `pbkdf2$sha256$${iterations}$${toBase64(salt)}$${toBase64(hash)}`;
}

export function isEncodedPasswordHash(value: string): boolean {
  const parts = value.split("$");
  return (
    parts.length === 5 &&
    parts[0] === "pbkdf2" &&
    parts[1] === "sha256" &&
    Number.isInteger(Number(parts[2])) &&
    Number(parts[2]) > 0
  );
}

/** Returns false for malformed records rather than throwing, so login fails closed. */
export async function verifyPassword(
  password: string,
  encoded: string,
): Promise<boolean> {
  if (!isEncodedPasswordHash(encoded)) return false;
  const [, , iterations, salt, hash] = encoded.split("$");
  try {
    const expected = fromBase64(hash);
    const actual = await derive(password, fromBase64(salt), Number(iterations));
    return equalBytes(actual, expected);
  } catch {
    return false;
  }
}
