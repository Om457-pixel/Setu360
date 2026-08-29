export type FileCategory = "dataset" | "photo" | "video";

export type UploadMode = "production" | "demo" | "disabled";

export type UploadStatus =
  | "idle"
  | "validating"
  | "invalid"
  | "ready"
  | "authorizing"
  | "uploading"
  | "finalizing"
  | "succeeded"
  | "demo_uploading"
  | "demo_completed"
  | "failed"
  | "canceled";

export type UploadErrorCode =
  | "TOO_MANY_FILES"
  | "UNSUPPORTED_EXTENSION"
  | "EMPTY_FILE"
  | "FILE_TOO_LARGE"
  | "MIME_MISMATCH"
  | "DESCRIPTION_TOO_LONG"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "STORAGE_DISABLED"
  | "TRANSFER_FAILED"
  | "INSPECTION_FAILED"
  | "CLEANUP_FAILED";

export type UploadErrorField = "file" | "description" | "submission";

export interface UploadError {
  readonly code: UploadErrorCode;
  readonly message: string;
  readonly field?: UploadErrorField;
  readonly retryable: boolean;
}

export interface UploadProgress {
  readonly loadedBytes: number;
  readonly totalBytes: number;
  readonly percentage: number;
}
export interface UploadIntent {
  readonly submissionId: string;
  readonly idempotencyKey: string;
  readonly actorId: string;
  readonly storageKey: string;
  readonly safeDisplayName: string;
  readonly category: FileCategory;
  readonly declaredMimeType: string;
  readonly expectedBytes: number;
  readonly description?: string;
  readonly expiresAt: string;
}

export type UploadPersistence = "durable" | "none";
export type UploadReceiptStatus = "succeeded" | "demo_completed";

export interface UploadReceipt {
  readonly submissionId: string;
  readonly idempotencyKey: string;
  readonly safeDisplayName: string;
  readonly category: FileCategory;
  readonly mediaType: string;
  readonly sizeBytes: number;
  readonly completedAt: string;
  readonly actorId?: string;
  readonly objectId: string;
  readonly persistence: UploadPersistence;
  readonly status: UploadReceiptStatus;
}

export interface UploadFileMetadata {
  readonly name: string;
  readonly size: number;
  readonly type: string;
  readonly category: FileCategory;
}

export interface UploadClientInput<TFile = File> {
  readonly file: TFile;
  readonly submissionId: string;
  readonly idempotencyKey: string;
  readonly description?: string;
  readonly metadata: UploadFileMetadata;
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: UploadProgress) => void;
}

export interface UploadClient<TFile = File> {
  upload(input: UploadClientInput<TFile>): Promise<UploadReceipt>;
  cancel(): Promise<void>;
}
export type SupportedExtension =
  | "csv"
  | "json"
  | "xlsx"
  | "jpg"
  | "jpeg"
  | "png"
  | "webp"
  | "mp4"
  | "webm";

export type SupportedMimeType =
  | "text/csv"
  | "application/json"
  | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "video/mp4"
  | "video/webm";

export interface PolicyEntry {
  readonly category: FileCategory;
  /** Lowercase filename extensions without a leading period. */
  readonly extensions: readonly SupportedExtension[];
  readonly declaredMimeTypes: readonly SupportedMimeType[];
  readonly maxBytes: number;
}

export interface UploadPolicy {
  readonly maxFilesPerSubmission: 1;
  readonly maxDescriptionCodePoints: number;
  readonly entries: readonly PolicyEntry[];
}

export interface ValidationResult {
  readonly valid: boolean;
  readonly category?: FileCategory;
  readonly normalizedExtension?: SupportedExtension;
  readonly errors: readonly UploadError[];
}

export interface UploadFileCandidate {
  readonly name: string;
  readonly size: number;
  /** Browser-style declared media type. */
  readonly type?: string;
  /** Server-style alias for the declared media type. */
  readonly declaredMimeType?: string;
}

export interface FileSelectionResult<TFile> {
  readonly file?: TFile;
  readonly errors: readonly UploadError[];
}