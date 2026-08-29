import { describe, expect, it } from "vitest";
import {
  UploadServerError,
  createStructuredUploadLog,
  createUploadFailureLog,
  mapServerError,
  mapServerErrorResponse,
} from "./errors";

describe("safe upload server errors", () => {
  it("maps known failure kinds to stable public envelopes", () => {
    expect(
      mapServerErrorResponse(new UploadServerError("unauthenticated")),
    ).toEqual({
      status: 401,
      error: {
        code: "UNAUTHENTICATED",
        message: "Authentication is required to upload files.",
        field: "submission",
        retryable: false,
      },
    });

    expect(mapServerError(new UploadServerError("inspection"))).toEqual({
      code: "INSPECTION_FAILED",
      message: "The uploaded file could not be verified.",
      field: "submission",
      retryable: false,
    });
  });

  it("never exposes unknown error messages, causes, paths, tokens, or stacks", () => {
    const secret =
      "BLOB_READ_WRITE_TOKEN=secret C:\\private\\uploads\\object.json";
    const internal = new Error(secret);
    internal.stack = `Error: ${secret}\n at finalize (/srv/private/upload.ts:42:1)`;
    const wrapped = new UploadServerError("cleanup", { cause: internal });

    const serializedPublic = JSON.stringify(mapServerError(wrapped));
    const serializedUnknown = JSON.stringify(mapServerError(internal));

    for (const serialized of [serializedPublic, serializedUnknown]) {
      expect(serialized).not.toContain("secret");
      expect(serialized).not.toContain("private");
      expect(serialized).not.toContain("BLOB_READ_WRITE_TOKEN");
      expect(serialized).not.toContain("upload.ts");
      expect(serialized).not.toContain("stack");
    }
    expect(mapServerError(internal)).toMatchObject({
      code: "TRANSFER_FAILED",
      retryable: true,
    });
  });

  it("whitelists structured log fields and rejects unsafe identifiers", () => {
    const internal = new Error("token=secret /private/object metadata");
    const context = {
      correlationId: "corr_01-ABC",
      submissionId: "submission-123",
      operation: "finalization" as const,
      durationMs: 37,
      attempt: 2,
      token: "secret",
      objectKey: "private/uploads/actor/object.csv",
      stack: internal.stack,
    };

    expect(createUploadFailureLog(internal, context)).toEqual({
      level: "error",
      operation: "finalization",
      outcome: "failed",
      correlationId: "corr_01-ABC",
      submissionId: "submission-123",
      errorCode: "TRANSFER_FAILED",
      retryable: true,
      durationMs: 37,
      attempt: 2,
    });

    const unsafe = createStructuredUploadLog("warn", {
      correlationId: "../../token",
      submissionId: "Bearer secret.value",
      operation: "cleanup",
      outcome: "failed",
      durationMs: -1,
      attempt: Number.NaN,
    });
    expect(unsafe).toEqual({
      level: "warn",
      operation: "cleanup",
      outcome: "failed",
    });
    expect(JSON.stringify(unsafe)).not.toContain("secret");
  });
});