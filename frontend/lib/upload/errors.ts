import type { UploadError, UploadErrorCode } from "./types";

export type UploadServerFailureKind =
  | "unauthenticated"
  | "forbidden"
  | "storage-disabled"
  | "transfer"
  | "inspection"
  | "cleanup"
  | "unexpected";

export type UploadErrorHttpStatus = 401 | 403 | 422 | 500 | 503;

interface PublicErrorDefinition {
  readonly status: UploadErrorHttpStatus;
  readonly code: UploadErrorCode;
  readonly message: string;
  readonly retryable: boolean;
}

const PUBLIC_ERRORS: Readonly<Record<UploadServerFailureKind, PublicErrorDefinition>> =
  Object.freeze({
    unauthenticated: Object.freeze({
      status: 401,
      code: "UNAUTHENTICATED",
      message: "Authentication is required to upload files.",
      retryable: false,
    }),
    forbidden: Object.freeze({
      status: 403,
      code: "FORBIDDEN",
      message: "You do not have permission to upload files.",
      retryable: false,
    }),
    "storage-disabled": Object.freeze({
      status: 503,
      code: "STORAGE_DISABLED",
      message: "Upload storage is not available.",
      retryable: false,
    }),
    transfer: Object.freeze({
      status: 503,
      code: "TRANSFER_FAILED",
      message: "The upload could not be completed. Please retry.",
      retryable: true,
    }),
    inspection: Object.freeze({
      status: 422,
      code: "INSPECTION_FAILED",
      message: "The uploaded file could not be verified.",
      retryable: false,
    }),
    cleanup: Object.freeze({
      status: 500,
      code: "CLEANUP_FAILED",
      message:
        "The upload could not be completed safely. Contact support with the submission ID.",
      retryable: false,
    }),
    unexpected: Object.freeze({
      status: 500,
      code: "TRANSFER_FAILED",
      message: "The upload service encountered an unexpected error. Please retry.",
      retryable: true,
    }),
  });

/**
 * Carries an internal cause while exposing only a closed, non-sensitive failure kind.
 * The cause and stack must never be serialized into an HTTP response or log entry.
 */
export class UploadServerError extends Error {
  readonly kind: UploadServerFailureKind;

  constructor(kind: UploadServerFailureKind, options?: ErrorOptions) {
    super(`Upload server failure: ${kind}`, options);
    this.name = "UploadServerError";
    this.kind = kind;
  }
}

export interface MappedUploadServerError {
  readonly status: UploadErrorHttpStatus;
  readonly error: UploadError;
}

function definitionFor(error: unknown): PublicErrorDefinition {
  return error instanceof UploadServerError
    ? PUBLIC_ERRORS[error.kind]
    : PUBLIC_ERRORS.unexpected;
}

/** Returns the stable public envelope only; internal error text is never inspected. */
export function mapServerError(error: unknown): UploadError {
  const definition = definitionFor(error);
  return Object.freeze({
    code: definition.code,
    message: definition.message,
    field: "submission",
    retryable: definition.retryable,
  });
}

/** Maps an internal failure to both its HTTP status and stable public envelope. */
export function mapServerErrorResponse(error: unknown): MappedUploadServerError {
  const definition = definitionFor(error);
  return Object.freeze({
    status: definition.status,
    error: mapServerError(error),
  });
}

export type UploadLogLevel = "info" | "warn" | "error";
export type UploadLogOperation =
  | "authorization"
  | "configuration"
  | "intent"
  | "transfer"
  | "inspection"
  | "finalization"
  | "cleanup"
  | "cancellation";
export type UploadLogOutcome = "started" | "succeeded" | "failed" | "canceled";

export interface UploadLogContext {
  readonly correlationId?: string;
  readonly submissionId?: string;
  readonly operation: UploadLogOperation;
  readonly outcome: UploadLogOutcome;
  readonly durationMs?: number;
  readonly attempt?: number;
}

export interface StructuredUploadLog {
  readonly level: UploadLogLevel;
  readonly operation: UploadLogOperation;
  readonly outcome: UploadLogOutcome;
  readonly correlationId?: string;
  readonly submissionId?: string;
  readonly errorCode?: UploadErrorCode;
  readonly retryable?: boolean;
  readonly durationMs?: number;
  readonly attempt?: number;
}

const SAFE_IDENTIFIER = /^[A-Za-z0-9_-]{1,64}$/;

function safeIdentifier(value: string | undefined): string | undefined {
  const candidate = value?.trim();
  return candidate && SAFE_IDENTIFIER.test(candidate) ? candidate : undefined;
}

function safeNonNegativeInteger(value: number | undefined): number | undefined {
  return value !== undefined && Number.isSafeInteger(value) && value >= 0
    ? value
    : undefined;
}

/**
 * Builds a structured entry from a strict allowlist. Extra runtime properties,
 * raw errors, object keys, metadata, credentials, paths, and stacks are discarded.
 */
export function createStructuredUploadLog(
  level: UploadLogLevel,
  context: UploadLogContext,
  publicError?: UploadError,
): StructuredUploadLog {
  const correlationId = safeIdentifier(context.correlationId);
  const submissionId = safeIdentifier(context.submissionId);
  const durationMs = safeNonNegativeInteger(context.durationMs);
  const attempt = safeNonNegativeInteger(context.attempt);

  return Object.freeze({
    level,
    operation: context.operation,
    outcome: context.outcome,
    ...(correlationId ? { correlationId } : {}),
    ...(submissionId ? { submissionId } : {}),
    ...(publicError
      ? { errorCode: publicError.code, retryable: publicError.retryable }
      : {}),
    ...(durationMs !== undefined ? { durationMs } : {}),
    ...(attempt !== undefined ? { attempt } : {}),
  });
}

/** Builds an error-level log without retaining or serializing the internal failure. */
export function createUploadFailureLog(
  error: unknown,
  context: Omit<UploadLogContext, "outcome">,
): StructuredUploadLog {
  return createStructuredUploadLog(
    "error",
    { ...context, outcome: "failed" },
    mapServerError(error),
  );
}