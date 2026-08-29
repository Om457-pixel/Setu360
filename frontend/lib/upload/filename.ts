import { SUPPORTED_EXTENSIONS } from "./policy";
import type { SupportedExtension } from "./types";

export const MAX_SAFE_DISPLAY_NAME_CODE_POINTS = 255 as const;
export const PRIVATE_UPLOAD_NAMESPACE = "private/uploads" as const;

const SUPPORTED_EXTENSION_SET: ReadonlySet<string> = new Set(SUPPORTED_EXTENSIONS);
const PATH_SEPARATOR_PATTERN = /[\\/\u2044\u2215\u29f8]/gu;
const UNSAFE_CHARACTER_PATTERN = /[<>:"|?*]/gu;
const UNICODE_CONTROL_OR_FORMAT_PATTERN = /\p{C}/gu;
const WINDOWS_RESERVED_STEM_PATTERN = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/iu;
const RESERVED_ONLY_PATTERN = /^[.\s_-]+$/u;
const SAFE_ACTOR_SCOPE_PATTERN = /^[A-Za-z0-9_-]{1,64}$/u;

function requireAllowedExtension(extension: string): SupportedExtension {
  const normalized = extension.normalize("NFKC").trim().toLowerCase().replace(/^\./u, "");

  if (!SUPPORTED_EXTENSION_SET.has(normalized)) {
    throw new TypeError("Storage extension is not allowed by the upload policy.");
  }

  return normalized as SupportedExtension;
}

function extractFilenameSegment(filename: string): string {
  const normalized = filename.normalize("NFKC").replace(PATH_SEPARATOR_PATTERN, "/");
  return normalized.split("/").at(-1) ?? "";
}

function sanitizeStem(segment: string): string {
  const finalDot = segment.lastIndexOf(".");
  const withoutExtension = finalDot >= 0 ? segment.slice(0, finalDot) : segment;

  return withoutExtension
    .replace(UNICODE_CONTROL_OR_FORMAT_PATTERN, "")
    .replace(UNSAFE_CHARACTER_PATTERN, " ")
    .replace(/\s+/gu, " ")
    .replace(/\.{2,}/gu, ".")
    .replace(/^[.\s]+|[.\s]+$/gu, "");
}

function isReservedStem(stem: string): boolean {
  return (
    stem.length === 0 ||
    RESERVED_ONLY_PATTERN.test(stem) ||
    WINDOWS_RESERVED_STEM_PATTERN.test(stem)
  );
}
function truncateStem(stem: string, extension: SupportedExtension): string {
  const suffixLength = Array.from(`.${extension}`).length;
  const maximumStemLength = MAX_SAFE_DISPLAY_NAME_CODE_POINTS - suffixLength;
  return Array.from(stem)
    .slice(0, maximumStemLength)
    .join("")
    .replace(/[.\s]+$/gu, "");
}

/**
 * Produces a bounded, non-path-authoritative name for display and audit fields.
 * The extension comes from validated policy data, never from the untrusted name.
 */
export function sanitizeFilename(
  filename: string,
  allowedExtension: SupportedExtension | string,
): string {
  const extension = requireAllowedExtension(allowedExtension);
  const segment = extractFilenameSegment(filename);
  const sanitizedStem = sanitizeStem(segment);
  const safeStem = isReservedStem(sanitizedStem) ? "upload" : sanitizedStem;
  const boundedStem = truncateStem(safeStem, extension);
  const finalStem = isReservedStem(boundedStem) ? "upload" : boundedStem;

  return `${finalStem}.${extension}`;
}

/**
 * Generates a private object key without granting path authority to a filename.
 * Actor scope must already be a server-controlled opaque identifier.
 */
export function generateStorageKey(
  actorScope: string,
  allowedExtension: SupportedExtension | string,
): string {
  if (!SAFE_ACTOR_SCOPE_PATTERN.test(actorScope)) {
    throw new TypeError("Actor scope must be a server-controlled safe identifier.");
  }

  const extension = requireAllowedExtension(allowedExtension);
  const randomUuid = globalThis.crypto?.randomUUID;
  if (typeof randomUuid !== "function") {
    throw new Error("Secure UUID generation is unavailable.");
  }

  const month = new Date().toISOString().slice(0, 7);
  const identifier = randomUuid.call(globalThis.crypto).toLowerCase();
  return `${PRIVATE_UPLOAD_NAMESPACE}/${actorScope}/${month}/${identifier}.${extension}`;
}
