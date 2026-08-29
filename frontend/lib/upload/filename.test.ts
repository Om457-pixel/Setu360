import { describe, expect, it } from "vitest";
import {
  generateStorageKey,
  MAX_SAFE_DISPLAY_NAME_CODE_POINTS,
  sanitizeFilename,
} from "./filename";

describe("secure upload filenames", () => {
  it("normalizes Unicode and removes path, traversal, controls, and bidi formatting", () => {
    expect(
      sanitizeFilename("..\\unsafe/Ａ\u030A report\u202e..CSV", "csv"),
    ).toBe("Å report.csv");
    expect(sanitizeFilename("../../secret/\u0000CON.csv", "csv")).toBe(
      "upload.csv",
    );
    expect(sanitizeFilename("../../", "json")).toBe("upload.json");
  });

  it("uses a safe fallback and bounds the display name by Unicode code points", () => {
    expect(sanitizeFilename("...___---.png", "png")).toBe("upload.png");

    const displayName = sanitizeFilename(`${"😀".repeat(300)}.webp`, "webp");
    expect(Array.from(displayName)).toHaveLength(
      MAX_SAFE_DISPLAY_NAME_CODE_POINTS,
    );
    expect(displayName.endsWith(".webp")).toBe(true);
  });

  it("rejects extensions outside the policy allowlist", () => {
    expect(() => sanitizeFilename("payload.exe", "exe")).toThrow(
      "not allowed",
    );
  });
});

describe("private upload storage keys", () => {
  it("uses a private namespace, safe actor scope, UUID, and allowlisted extension", () => {
    const first = generateStorageKey("actor_42", ".CSV");
    const second = generateStorageKey("actor_42", "csv");
    const keyPattern = /^private\/uploads\/actor_42\/\d{4}-\d{2}\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.csv$/u;

    expect(first).toMatch(keyPattern);
    expect(second).toMatch(keyPattern);
    expect(second).not.toBe(first);
  });

  it("fails closed for path-like actor scopes and unsupported extensions", () => {
    expect(() => generateStorageKey("../actor", "csv")).toThrow("Actor scope");
    expect(() => generateStorageKey("actor", "php")).toThrow("not allowed");
  });
});
