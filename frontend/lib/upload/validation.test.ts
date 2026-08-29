import { describe, expect, it } from "vitest";
import { POLICY_ENTRIES } from "./policy";
import {
  canSubmit,
  classifyFile,
  countUnicodeCodePoints,
  normalizeFileExtension,
  selectSingleFile,
  validateDescription,
  validateUpload,
} from "./validation";
import type { UploadFileCandidate } from "./types";

const file = (
  name: string,
  size: number,
  type: string,
): UploadFileCandidate => ({ name, size, type });

describe("upload classification and validation", () => {
  it("normalizes only the final filename extension deterministically", () => {
    expect(normalizeFileExtension("C:\\fakepath\\report.Final.CSV")).toBe("csv");
    expect(normalizeFileExtension("report")).toBeUndefined();
    expect(normalizeFileExtension("report.")).toBeUndefined();
  });

  it("classifies every policy-compatible extension and MIME pair", () => {
    for (const entry of POLICY_ENTRIES) {
      for (const extension of entry.extensions) {
        expect(
          classifyFile(`evidence.${extension.toUpperCase()}`, entry.declaredMimeTypes[0]),
        ).toBe(entry.category);
      }
    }
    expect(classifyFile("image.png", "image/jpeg")).toBeUndefined();
  });

  it("selects exactly one file and rejects multiple files", () => {
    const candidate = file("data.csv", 1, "text/csv");
    expect(selectSingleFile([candidate])).toEqual({ file: candidate, errors: [] });
    expect(selectSingleFile([])).toEqual({ errors: [] });
    expect(selectSingleFile([candidate, candidate]).errors[0]).toMatchObject({
      code: "TOO_MANY_FILES",
      field: "file",
      retryable: false,
    });
  });
});

describe("validation boundaries and gating", () => {
  it("counts Unicode code points rather than UTF-16 code units", () => {
    expect(countUnicodeCodePoints("😀")).toBe(1);
    expect(validateDescription("😀".repeat(500))).toEqual([]);
    expect(validateDescription("😀".repeat(501))[0]).toMatchObject({
      code: "DESCRIPTION_TOO_LONG",
      field: "description",
    });
  });

  it("accepts exact category limits and gates submission", () => {
    const result = validateUpload(
      [file("archive.MP4", 100_000_000, "VIDEO/MP4")],
      "Evidence",
    );
    expect(result).toMatchObject({
      valid: true,
      category: "video",
      normalizedExtension: "mp4",
      errors: [],
    });
    expect(canSubmit(result)).toBe(true);
    expect(canSubmit(validateUpload([], ""))).toBe(false);
  });

  it("reports validation failures in stable public priority order", () => {
    const result = validateUpload(
      [file("photo.png", 10_000_001, "image/jpeg")],
      "x".repeat(501),
    );
    expect(result.errors.map(({ code }) => code)).toEqual([
      "FILE_TOO_LARGE",
      "MIME_MISMATCH",
      "DESCRIPTION_TOO_LONG",
    ]);
    expect(result.errors[0].message).toContain("10000001");
    expect(result.errors[0].message).toContain("10000000");
    expect(canSubmit(result)).toBe(false);
  });

  it("prioritizes count and unsupported-extension errors", () => {
    const many = validateUpload(
      [file("a.csv", 1, "text/csv"), file("b.csv", 1, "text/csv")],
      "x".repeat(501),
    );
    expect(many.errors.map(({ code }) => code)).toEqual([
      "TOO_MANY_FILES",
      "DESCRIPTION_TOO_LONG",
    ]);

    const unsupported = validateUpload(
      [file("payload.exe", 0, "application/octet-stream")],
      "",
    );
    expect(unsupported.errors.map(({ code }) => code)).toEqual([
      "UNSUPPORTED_EXTENSION",
      "EMPTY_FILE",
    ]);
  });
});
