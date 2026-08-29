import type {
  PolicyEntry,
  SupportedExtension,
  SupportedMimeType,
  UploadPolicy,
} from "./types";

export const MAX_FILES_PER_SUBMISSION = 1 as const;
export const MAX_DESCRIPTION_CODE_POINTS = 500 as const;
export const DATASET_MAX_BYTES = 10_000_000 as const;
export const PHOTO_MAX_BYTES = 10_000_000 as const;
export const VIDEO_MAX_BYTES = 100_000_000 as const;

export const POLICY_ENTRIES: readonly PolicyEntry[] = Object.freeze([
  Object.freeze({
    category: "dataset",
    extensions: Object.freeze(["csv"] as const),
    declaredMimeTypes: Object.freeze(["text/csv"] as const),
    maxBytes: DATASET_MAX_BYTES,
  }),
  Object.freeze({
    category: "dataset",
    extensions: Object.freeze(["json"] as const),
    declaredMimeTypes: Object.freeze(["application/json"] as const),
    maxBytes: DATASET_MAX_BYTES,
  }),
  Object.freeze({
    category: "dataset",
    extensions: Object.freeze(["xlsx"] as const),
    declaredMimeTypes: Object.freeze([
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ] as const),
    maxBytes: DATASET_MAX_BYTES,
  }),
  Object.freeze({
    category: "photo",
    extensions: Object.freeze(["jpg", "jpeg"] as const),
    declaredMimeTypes: Object.freeze(["image/jpeg"] as const),
    maxBytes: PHOTO_MAX_BYTES,
  }),
  Object.freeze({
    category: "photo",
    extensions: Object.freeze(["png"] as const),
    declaredMimeTypes: Object.freeze(["image/png"] as const),
    maxBytes: PHOTO_MAX_BYTES,
  }),
  Object.freeze({
    category: "photo",
    extensions: Object.freeze(["webp"] as const),
    declaredMimeTypes: Object.freeze(["image/webp"] as const),
    maxBytes: PHOTO_MAX_BYTES,
  }),
  Object.freeze({
    category: "video",
    extensions: Object.freeze(["mp4"] as const),
    declaredMimeTypes: Object.freeze(["video/mp4"] as const),
    maxBytes: VIDEO_MAX_BYTES,
  }),
  Object.freeze({
    category: "video",
    extensions: Object.freeze(["webm"] as const),
    declaredMimeTypes: Object.freeze(["video/webm"] as const),
    maxBytes: VIDEO_MAX_BYTES,
  }),
]);

export const SUPPORTED_EXTENSIONS: readonly SupportedExtension[] = Object.freeze(
  POLICY_ENTRIES.flatMap((entry) => entry.extensions),
);

export const SUPPORTED_MIME_TYPES: readonly SupportedMimeType[] = Object.freeze(
  POLICY_ENTRIES.flatMap((entry) => entry.declaredMimeTypes),
);

export const UPLOAD_POLICY: UploadPolicy = Object.freeze({
  maxFilesPerSubmission: MAX_FILES_PER_SUBMISSION,
  maxDescriptionCodePoints: MAX_DESCRIPTION_CODE_POINTS,
  entries: POLICY_ENTRIES,
});