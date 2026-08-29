import {
  DECOY_PASSWORD_HASH,
  hashPassword,
  isEncodedPasswordHash,
  verifyPassword,
} from "./password";
import { findUser, loadAuthConfig, parseUsers } from "./users";

// A low work factor keeps the suite fast; production uses the default.
const FAST_ITERATIONS = 1_000;

describe("password hashing", () => {
  it("verifies the correct password and rejects near misses", async () => {
    const encoded = await hashPassword("Setu360-strong-passphrase", FAST_ITERATIONS);

    expect(isEncodedPasswordHash(encoded)).toBe(true);
    await expect(verifyPassword("Setu360-strong-passphrase", encoded)).resolves.toBe(true);
    await expect(verifyPassword("setu360-strong-passphrase", encoded)).resolves.toBe(false);
    await expect(verifyPassword("Setu360-strong-passphras", encoded)).resolves.toBe(false);
    await expect(verifyPassword("", encoded)).resolves.toBe(false);
  });

  it("salts every hash so identical passwords differ on disk", async () => {
    const first = await hashPassword("same-password", FAST_ITERATIONS);
    const second = await hashPassword("same-password", FAST_ITERATIONS);
    expect(first).not.toEqual(second);
  });

  it("fails closed on malformed records", async () => {
    for (const record of ["", "plaintext", "pbkdf2$sha256$0$a$b", "bcrypt$12$x$y$z"]) {
      expect(isEncodedPasswordHash(record)).toBe(false);
      await expect(verifyPassword("anything", record)).resolves.toBe(false);
    }
  });

  it("never accepts a password against the timing decoy", async () => {
    await expect(verifyPassword("anything", DECOY_PASSWORD_HASH)).resolves.toBe(false);
  });
});

describe("account loading", () => {
  const valid = JSON.stringify([
    {
      username: "admin",
      displayName: "Team VisionX",
      role: "State Administrator",
      passwordHash: "pbkdf2$sha256$210000$c2FsdA==$aGFzaA==",
    },
  ]);

  it("parses well-formed records", () => {
    const users = parseUsers(valid);
    expect(users).toHaveLength(1);
    expect(users[0].role).toBe("State Administrator");
  });

  it("drops records without a usable password hash", () => {
    const raw = JSON.stringify([
      { username: "a", displayName: "A", role: "R", passwordHash: "" },
      { username: "b", displayName: "B", role: "R" },
      { username: "", displayName: "C", role: "R", passwordHash: "pbkdf2$sha256$1$a$b" },
    ]);
    expect(parseUsers(raw)).toHaveLength(0);
  });

  it("returns no accounts for missing or invalid JSON", () => {
    expect(parseUsers(undefined)).toHaveLength(0);
    expect(parseUsers("")).toHaveLength(0);
    expect(parseUsers("{not json")).toHaveLength(0);
    expect(parseUsers('{"username":"a"}')).toHaveLength(0);
  });

  it("matches usernames case-insensitively", () => {
    const users = parseUsers(valid);
    expect(findUser(users, "ADMIN")?.username).toBe("admin");
    expect(findUser(users, " admin ")?.username).toBe("admin");
    expect(findUser(users, "nobody")).toBeUndefined();
  });

  it("reports auth as unconfigured without both a secret and an account", () => {
    expect(loadAuthConfig({}).configured).toBe(false);
    expect(loadAuthConfig({ SETU360_SESSION_SECRET: "a".repeat(48) }).configured).toBe(false);
    expect(loadAuthConfig({ SETU360_USERS: valid }).configured).toBe(false);
    expect(
      loadAuthConfig({ SETU360_SESSION_SECRET: "short", SETU360_USERS: valid }).configured,
    ).toBe(false);
    expect(
      loadAuthConfig({ SETU360_SESSION_SECRET: "a".repeat(48), SETU360_USERS: valid })
        .configured,
    ).toBe(true);
  });
});
