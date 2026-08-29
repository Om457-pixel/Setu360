import { SUPPORTED_EXTENSIONS, UPLOAD_POLICY } from "./policy";
import type {
  FileCategory,
  FileSelectionResult,
  PolicyEntry,
  SupportedExtension,
  UploadError,
  UploadErrorCode,
  UploadFileCandidate,
  ValidationResult,
} from "./types";

const ERROR_PRIORITY: Readonly<Partial<Record<UploadErrorCode, number>>> =
  Object.freeze({
    TOO_MANY_FILES: 0,
    UNSUPPORTED_EXTENSION: 1,
    EMPTY_FILE: 2,
    FILE_TOO_LARGE: 3,
    MIME_MISMATCH: 4,
    DESCRIPTION_TOO_LONG: 5,
  });

const SUPPORTED_EXTENSION_SET = new Set<string>(SUPPORTED_EXTENSIONS);
const SUPPORTED_EXTENSION_MESSAGE = SUPPORTED_EXTENSIONS.map(
  (extension) => `.${extension}`,
).join(", ");

function error(
  code: UploadErrorCode,
  message: string,
  field: "file" | "description",
): UploadError {
  return { code, message, field, retryable: false };
}

export function normalizeFileExtension(filename: string): string | undefined {
  const basename = filename.slice(
    Math.max(filename.lastIndexOf("/"), filename.lastIndexOf("\\")) + 1,
  );
  const dot = basename.lastIndexOf(".");
  if (dot < 0 || dot === basename.length - 1) return undefined;
  return basename.slice(dot + 1).toLowerCase();
}

export const normalizeExtension = normalizeFileExtension;

export function isSupportedExtension(
  extension: string | undefined,
): extension is SupportedExtension {
  return extension !== undefined && SUPPORTED_EXTENSION_SET.has(extension);
}

function policyForExtension(extension: SupportedExtension): PolicyEntry {
  const entry = UPLOAD_POLICY.entries.find((candidate) =>
    candidate.extensions.includes(extension),
  );
  if (!entry) throw new Error(`Upload policy missing extension: ${extension}`);
  return entry;
}

function declaredMimeOf(file: UploadFileCandidate): string {
  return (file.declaredMimeType ?? file.type ?? "").trim().toLowerCase();
}

export function isDeclaredMimeCompatible(
  extension: SupportedExtension,
  declaredMimeType: string,
): boolean {
  const normalizedMime = declaredMimeType.trim().toLowerCase();
  return policyForExtension(extension).declaredMimeTypes.some(
    (allowedMime) => allowedMime === normalizedMime,
  );
}

export function classifyFile(
  fileOrName: UploadFileCandidate | string,
  declaredMimeType?: string,
): FileCategory | undefined {
  const name = typeof fileOrName === "string" ? fileOrName : fileOrName.name;
  const mime =
    typeof fileOrName === "string"
      ? (declaredMimeType ?? "")
      : declaredMimeOf(fileOrName);
  const extension = normalizeFileExtension(name);
  if (!isSupportedExtension(extension)) return undefined;
  return isDeclaredMimeCompatible(extension, mime)
    ? policyForExtension(extension).category
    : undefined;
}

export function countUnicodeCodePoints(value: string): number {
  return Array.from(value).length;
}

export function validateDescription(description: string): readonly UploadError[] {
  const count = countUnicodeCodePoints(description);
  if (count <= UPLOAD_POLICY.maxDescriptionCodePoints) return [];
  return [
    error(
      "DESCRIPTION_TOO_LONG",
      `Description must be ${UPLOAD_POLICY.maxDescriptionCodePoints} Unicode characters or fewer (received ${count}).`,
      "description",
    ),
  ];
}

export function selectSingleFile<TFile>(
  files: ArrayLike<TFile> | null | undefined,
): FileSelectionResult<TFile> {
  const count = files?.length ?? 0;
  if (count === 1) return { file: files![0], errors: [] };
  if (count <= UPLOAD_POLICY.maxFilesPerSubmission) return { errors: [] };
  return {
    errors: [
      error(
        "TOO_MANY_FILES",
        "Only one file can be selected per submission.",
        "file",
      ),
    ],
  };
}

export function sortValidationErrors(
  errors: readonly UploadError[],
): readonly UploadError[] {
  return errors
    .map((item, index) => ({ item, index }))
    .sort(
      (left, right) =>
        (ERROR_PRIORITY[left.item.code] ?? Number.MAX_SAFE_INTEGER) -
          (ERROR_PRIORITY[right.item.code] ?? Number.MAX_SAFE_INTEGER) ||
        left.index - right.index,
    )
    .map(({ item }) => item);
}

export function validateFile(
  file: UploadFileCandidate,
  description = "",
): ValidationResult {
  const errors: UploadError[] = [];
  const rawExtension = normalizeFileExtension(file.name);
  const extension = isSupportedExtension(rawExtension) ? rawExtension : undefined;
  const entry = extension ? policyForExtension(extension) : undefined;

  if (!extension) {
    errors.push(
      error(
        "UNSUPPORTED_EXTENSION",
        `Unsupported file extension. Supported extensions: ${SUPPORTED_EXTENSION_MESSAGE}.`,
        "file",
      ),
    );
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    errors.push(
      error("EMPTY_FILE", "The selected file must contain at least one byte.", "file"),
    );
  } else if (entry && file.size > entry.maxBytes) {
    errors.push(
      error(
        "FILE_TOO_LARGE",
        `The selected file is ${file.size} bytes; the ${entry.category} limit is ${entry.maxBytes} bytes.`,
        "file",
      ),
    );
  }

  if (extension && !isDeclaredMimeCompatible(extension, declaredMimeOf(file))) {
    const displayedMime = declaredMimeOf(file) || "(empty)";
    errors.push(
      error(
        "MIME_MISMATCH",
        `Declared media type "${displayedMime}" is not compatible with .${extension} files.`,
        "file",
      ),
    );
  }

  errors.push(...validateDescription(description));
  const orderedErrors = sortValidationErrors(errors);
  return {
    valid: extension !== undefined && orderedErrors.length === 0,
    ...(entry ? { category: entry.category } : {}),
    ...(extension ? { normalizedExtension: extension } : {}),
    errors: orderedErrors,
  };
}

export function validateUpload(
  files: ArrayLike<UploadFileCandidate> | null | undefined,
  description = "",
): ValidationResult {
  const selection = selectSingleFile(files);
  if (selection.file) return validateFile(selection.file, description);

  const errors = sortValidationErrors([
    ...selection.errors,
    ...validateDescription(description),
  ]);
  return { valid: false, errors };
}

export const validateUploadSelection = validateUpload;

export function canSubmit(result: ValidationResult): boolean {
  return (
    result.valid &&
    result.errors.length === 0 &&
    result.category !== undefined &&
    result.normalizedExtension !== undefined
  );
}
