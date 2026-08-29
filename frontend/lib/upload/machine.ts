import type {
  FileCategory,
  SupportedExtension,
  UploadError,
  UploadProgress,
  UploadReceipt,
  UploadStatus,
} from "./types";

export type UploadMachineStatus = "closed" | UploadStatus;
export type UploadTarget = "production" | "demo";

export interface UploadIdentity {
  readonly submissionId: string;
  readonly idempotencyKey: string;
}

export interface UploadState<TFile = File> {
  readonly status: UploadMachineStatus;
  readonly file: TFile | null;
  readonly description: string;
  readonly category: FileCategory | null;
  readonly normalizedExtension: SupportedExtension | null;
  readonly identity: UploadIdentity | null;
  readonly errors: readonly UploadError[];
  readonly progress: UploadProgress | null;
  readonly receipt: UploadReceipt | null;
  readonly retryTarget: UploadTarget | null;
}

export type UploadEvent<TFile = File> =
  | { readonly type: "OPEN" }
  | { readonly type: "CLOSE" }
  | { readonly type: "RESET" }
  | { readonly type: "SELECT_FILE"; readonly file: TFile }
  | { readonly type: "SET_DESCRIPTION"; readonly description: string }
  | {
      readonly type: "VALIDATION_SUCCEEDED";
      readonly category: FileCategory;
      readonly normalizedExtension: SupportedExtension;
    }
  | { readonly type: "VALIDATION_FAILED"; readonly errors: readonly UploadError[] }
  | { readonly type: "SUBMIT_PRODUCTION"; readonly identity: UploadIdentity }
  | { readonly type: "SUBMIT_DEMO"; readonly identity: UploadIdentity }
  | { readonly type: "AUTHORIZED" }
  | { readonly type: "PROGRESS"; readonly progress: UploadProgress }
  | { readonly type: "TRANSFERRED" }
  | { readonly type: "SUCCEEDED"; readonly receipt: UploadReceipt }
  | { readonly type: "DEMO_COMPLETED"; readonly receipt: UploadReceipt }
  | { readonly type: "FAILED"; readonly error: UploadError }
  | { readonly type: "CANCELED" }
  | { readonly type: "RETRY" };
const ACTIVE_STATUSES: ReadonlySet<UploadMachineStatus> = new Set([
  "authorizing",
  "uploading",
  "finalizing",
  "demo_uploading",
]);

const TERMINAL_STATUSES: ReadonlySet<UploadMachineStatus> = new Set([
  "succeeded",
  "demo_completed",
  "failed",
  "canceled",
]);

export function isActiveTransferStatus(status: UploadMachineStatus): boolean {
  return ACTIVE_STATUSES.has(status);
}

export function isTerminalUploadStatus(status: UploadMachineStatus): boolean {
  return TERMINAL_STATUSES.has(status);
}

export function createInitialUploadState<TFile = File>(): UploadState<TFile> {
  return {
    status: "idle",
    file: null,
    description: "",
    category: null,
    normalizedExtension: null,
    identity: null,
    errors: [],
    progress: null,
    receipt: null,
    retryTarget: null,
  };
}

export const initialUploadState: UploadState = createInitialUploadState();

function createClosedUploadState<TFile>(): UploadState<TFile> {
  return { ...createInitialUploadState<TFile>(), status: "closed" };
}

function receiptMatchesIdentity(
  receipt: UploadReceipt,
  identity: UploadIdentity | null,
): boolean {
  return (
    identity !== null &&
    receipt.submissionId === identity.submissionId &&
    receipt.idempotencyKey === identity.idempotencyKey
  );
}

function canEditSelection(status: UploadMachineStatus): boolean {
  return (
    !isActiveTransferStatus(status) &&
    !isTerminalUploadStatus(status) &&
    status !== "closed"
  );
}

function retryTargetFor(status: UploadMachineStatus): UploadTarget | null {
  if (status === "demo_uploading") return "demo";
  if (status === "authorizing" || status === "uploading" || status === "finalizing") {
    return "production";
  }
  return null;
}

export function uploadReducer<TFile>(
  state: UploadState<TFile>,
  event: UploadEvent<TFile>,
): UploadState<TFile> {
  if (event.type === "RESET") return createInitialUploadState<TFile>();

  if (event.type === "OPEN") {
    return state.status === "closed" ? createInitialUploadState<TFile>() : state;
  }

  if (event.type === "CLOSE") {
    return isActiveTransferStatus(state.status)
      ? state
      : createClosedUploadState<TFile>();
  }

  if (event.type === "SELECT_FILE") {
    if (!canEditSelection(state.status)) return state;
    return {
      ...createInitialUploadState<TFile>(),
      status: "validating",
      file: event.file,
      description: state.description,
    };
  }

  if (event.type === "SET_DESCRIPTION") {
    return canEditSelection(state.status)
      ? { ...state, description: event.description }
      : state;
  }
  switch (event.type) {
    case "VALIDATION_SUCCEEDED":
      if (state.status !== "validating" || state.file === null) return state;
      return {
        ...state,
        status: "ready",
        category: event.category,
        normalizedExtension: event.normalizedExtension,
        errors: [],
      };

    case "VALIDATION_FAILED":
      if (state.status !== "validating") return state;
      return {
        ...state,
        status: "invalid",
        category: null,
        normalizedExtension: null,
        errors: event.errors,
      };

    case "SUBMIT_PRODUCTION":
      if (state.status !== "ready" || state.file === null) return state;
      return {
        ...state,
        status: "authorizing",
        identity: event.identity,
        errors: [],
        progress: null,
        receipt: null,
        retryTarget: null,
      };

    case "SUBMIT_DEMO":
      if (state.status !== "ready" || state.file === null) return state;
      return {
        ...state,
        status: "demo_uploading",
        identity: event.identity,
        errors: [],
        progress: null,
        receipt: null,
        retryTarget: null,
      };

    case "AUTHORIZED":
      return state.status === "authorizing"
        ? { ...state, status: "uploading" }
        : state;

    case "PROGRESS":
      return state.status === "uploading" || state.status === "demo_uploading"
        ? { ...state, progress: event.progress }
        : state;

    case "TRANSFERRED":
      return state.status === "uploading"
        ? { ...state, status: "finalizing" }
        : state;

    case "FAILED": {
      const retryTarget = retryTargetFor(state.status);
      if (retryTarget === null) return state;
      return {
        ...state,
        status: "failed",
        errors: [event.error],
        receipt: null,
        retryTarget,
      };
    }

    case "CANCELED":
      return isActiveTransferStatus(state.status)
        ? {
            ...state,
            status: "canceled",
            errors: [],
            receipt: null,
            retryTarget: null,
          }
        : state;

    case "RETRY":
      if (
        state.status !== "failed" ||
        state.identity === null ||
        state.retryTarget === null ||
        !state.errors.some((error) => error.retryable)
      ) {
        return state;
      }
      return {
        ...state,
        status:
          state.retryTarget === "production" ? "authorizing" : "demo_uploading",
        errors: [],
        progress: null,
        receipt: null,
        retryTarget: null,
      };
    case "SUCCEEDED":
      if (
        state.status !== "finalizing" ||
        event.receipt.status !== "succeeded" ||
        event.receipt.persistence !== "durable" ||
        !receiptMatchesIdentity(event.receipt, state.identity)
      ) {
        return state;
      }
      return {
        ...state,
        status: "succeeded",
        errors: [],
        progress: null,
        receipt: event.receipt,
        retryTarget: null,
      };

    case "DEMO_COMPLETED":
      if (
        state.status !== "demo_uploading" ||
        event.receipt.status !== "demo_completed" ||
        event.receipt.persistence !== "none" ||
        !receiptMatchesIdentity(event.receipt, state.identity)
      ) {
        return state;
      }
      return {
        ...state,
        status: "demo_completed",
        errors: [],
        progress: null,
        receipt: event.receipt,
        retryTarget: null,
      };
  }
}

export interface UploadController<TFile = File> {
  readonly state: UploadState<TFile>;
  readonly isActiveTransfer: boolean;
  readonly isTerminal: boolean;
  selectFile(file: TFile): void;
  setDescription(description: string): void;
  submit(): Promise<void>;
  cancel(): Promise<void>;
  retry(): Promise<void>;
  reset(): void;
  close(): void;
}
