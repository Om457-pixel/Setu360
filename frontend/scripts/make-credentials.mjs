/**
 * Generates the private environment values that enable Setu360 sign-in.
 *
 *   node scripts/make-credentials.mjs "admin" "Team VisionX" "State Administrator" [password]
 *
 * Prints SETU360_SESSION_SECRET and a SETU360_USERS entry. Passwords are never
 * stored, only a PBKDF2-HMAC-SHA256 hash. Keep the output out of git.
 */
import { randomBytes, webcrypto } from "node:crypto";

const ITERATIONS = 210_000;
const encoder = new TextEncoder();

async function hashPassword(password) {
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const key = await webcrypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await webcrypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS },
    key,
    256,
  );
  const b64 = (bytes) => Buffer.from(bytes).toString("base64");
  return `pbkdf2$sha256$${ITERATIONS}$${b64(salt)}$${b64(new Uint8Array(bits))}`;
}

const [username = "admin", displayName = "Team VisionX", role = "State Administrator"] =
  process.argv.slice(2);
const password = process.argv[5] ?? randomBytes(12).toString("base64url");

const passwordHash = await hashPassword(password);

console.log(`SETU360_SESSION_SECRET=${randomBytes(48).toString("base64url")}`);
console.log(
  `SETU360_USERS=${JSON.stringify([{ username, displayName, role, passwordHash }])}`,
);
console.log("");
console.log(`username: ${username}`);
console.log(`password: ${password}`);
