import { describe, expect, it } from "vitest";
import type { UploadError, UploadReceipt } from "./types";
import {
  createInitialUploadState,
  isActiveTransferStatus,
  isTerminalUploadStatus,
  uploadReducer,
  type UploadIdentity,
  type UploadState,
} from "./machine";

interface FakeFile {
  readonly name: string;
}

const file: FakeFile = { name: "evidence.csv" };
const identity: UploadIdentity = {
  submissionId: "submission-1",
  idempotencyKey: "idempotency-1",
};
const retryableError: UploadError = {
  code: "TRANSFER_FAILED",
  message: "Try again.",
  field: "submission",
  retryable: true,
};

function readyState(): UploadState<FakeFile> {
  let state = uploadReducer(createInitialUploadState<FakeFile>(), {
    type: "SELECT_FILE",
    file,
  });
  state = uploadReducer(state, {
    type: "VALIDATION_SUCCEEDED",
    category: "dataset",
    normalizedExtension: "csv",
  });
  return state;
}

function productionReceipt(): UploadReceipt {
  return {
    ...identity,
    safeDisplayName: file.name,
    category: "dataset",
    mediaType: "text/csv",
    sizeBytes: 10,
    completedAt: "2025-01-01T00:00:00.000Z",
    objectId: "object-1",
    persistence: "durable",
    status: "succeeded",
  };
}
describe("uploadReducer", () => {
  it("permits the production lifecycle and accepts success only after finalizing", () => {
    let state = readyState();
    const premature = uploadReducer(state, {
      type: "SUCCEEDED",
      receipt: productionReceipt(),
    });
    expect(premature).toBe(state);

    state = uploadReducer(state, { type: "SUBMIT_PRODUCTION", identity });
    state = uploadReducer(state, { type: "AUTHORIZED" });
    state = uploadReducer(state, { type: "TRANSFERRED" });
    state = uploadReducer(state, {
      type: "SUCCEEDED",
      receipt: productionReceipt(),
    });

    expect(state.status).toBe("succeeded");
    expect(state.receipt).toEqual(productionReceipt());
    expect(state.errors).toEqual([]);
  });

  it("returns the canonical initial state on reset", () => {
    let state = readyState();
    state = uploadReducer(state, { type: "SUBMIT_PRODUCTION", identity });
    state = uploadReducer(state, { type: "RESET" });

    expect(state).toEqual(createInitialUploadState<FakeFile>());
  });

  it("blocks replacement, duplicate submission, and close while active", () => {
    const active = uploadReducer(readyState(), {
      type: "SUBMIT_PRODUCTION",
      identity,
    });

    expect(
      uploadReducer(active, { type: "SELECT_FILE", file: { name: "other.csv" } }),
    ).toBe(active);
    expect(
      uploadReducer(active, {
        type: "SUBMIT_PRODUCTION",
        identity: { submissionId: "other", idempotencyKey: "other" },
      }),
    ).toBe(active);
    expect(uploadReducer(active, { type: "CLOSE" })).toBe(active);
    expect(active.file).toBe(file);
    expect(active.identity).toEqual(identity);
  });
  it("retains transfer identity on retry and clears stale errors on success", () => {
    let state = uploadReducer(readyState(), {
      type: "SUBMIT_PRODUCTION",
      identity,
    });
    state = uploadReducer(state, { type: "FAILED", error: retryableError });
    expect(state.status).toBe("failed");

    state = uploadReducer(state, { type: "RETRY" });
    expect(state.identity).toEqual(identity);
    expect(state.errors).toEqual([]);
    state = uploadReducer(state, { type: "AUTHORIZED" });
    state = uploadReducer(state, { type: "TRANSFERRED" });
    state = uploadReducer(state, {
      type: "SUCCEEDED",
      receipt: productionReceipt(),
    });

    expect(state.status).toBe("succeeded");
    expect(state.identity).toEqual(identity);
    expect(state.errors).toEqual([]);
  });

  it("does not retry non-retryable failures or accept a stale receipt", () => {
    let state = uploadReducer(readyState(), {
      type: "SUBMIT_PRODUCTION",
      identity,
    });
    state = uploadReducer(state, { type: "AUTHORIZED" });
    state = uploadReducer(state, { type: "TRANSFERRED" });
    const stale = uploadReducer(state, {
      type: "SUCCEEDED",
      receipt: { ...productionReceipt(), submissionId: "stale" },
    });
    expect(stale).toBe(state);

    const failed = uploadReducer(state, {
      type: "FAILED",
      error: { ...retryableError, retryable: false },
    });
    expect(uploadReducer(failed, { type: "RETRY" })).toBe(failed);
  });
});

describe("upload status guards", () => {
  it("classifies active and terminal states", () => {
    expect(isActiveTransferStatus("uploading")).toBe(true);
    expect(isActiveTransferStatus("ready")).toBe(false);
    expect(isTerminalUploadStatus("failed")).toBe(true);
    expect(isTerminalUploadStatus("finalizing")).toBe(false);
  });
});
