import {
  SESSION_TTL_SECONDS,
  createSessionPayload,
  isUsableSecret,
  signSession,
  toPublicUser,
  verifySession,
} from "./session";

const SECRET = "b".repeat(48);
const OTHER_SECRET = "c".repeat(48);
const USER = {
  username: "commissioner.pmc",
  displayName: "Pune Commissioner",
  role: "ULB Commissioner",
};

describe("session tokens", () => {
  it("round trips a signed payload", async () => {
    const now = Date.UTC(2026, 7, 28, 10, 0, 0);
    const payload = createSessionPayload(USER, now);
    const token = await signSession(payload, SECRET);

    await expect(verifySession(token, SECRET, now + 1000)).resolves.toEqual(payload);
    expect(payload.exp - payload.iat).toBe(SESSION_TTL_SECONDS);
  });

  it("rejects a token signed with a different secret", async () => {
    const token = await signSession(createSessionPayload(USER), SECRET);
    await expect(verifySession(token, OTHER_SECRET)).resolves.toBeNull();
  });

  it("rejects a tampered payload that keeps the original signature", async () => {
    const token = await signSession(createSessionPayload(USER), SECRET);
    const [, signature] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ ...createSessionPayload(USER), role: "State Administrator" }),
    )
      .toString("base64url")
      .replace(/=+$/, "");

    await expect(verifySession(`${forged}.${signature}`, SECRET)).resolves.toBeNull();
  });

  it("rejects an expired token", async () => {
    const now = Date.UTC(2026, 7, 28, 10, 0, 0);
    const token = await signSession(createSessionPayload(USER, now), SECRET);
    const afterExpiry = now + (SESSION_TTL_SECONDS + 1) * 1000;

    await expect(verifySession(token, SECRET, afterExpiry)).resolves.toBeNull();
  });

  it("rejects malformed input and missing secrets", async () => {
    await expect(verifySession(undefined, SECRET)).resolves.toBeNull();
    await expect(verifySession("not-a-token", SECRET)).resolves.toBeNull();
    await expect(verifySession("a.b", SECRET)).resolves.toBeNull();

    const token = await signSession(createSessionPayload(USER), SECRET);
    await expect(verifySession(token, undefined)).resolves.toBeNull();
    await expect(verifySession(token, "short")).resolves.toBeNull();
  });

  it("requires a secret of at least 32 characters", () => {
    expect(isUsableSecret(undefined)).toBe(false);
    expect(isUsableSecret("a".repeat(31))).toBe(false);
    expect(isUsableSecret("a".repeat(32))).toBe(true);
  });

  it("exposes only public fields to the client", () => {
    const payload = createSessionPayload(USER);
    expect(toPublicUser(payload)).toEqual({
      username: USER.username,
      displayName: USER.displayName,
      role: USER.role,
    });
  });
});
