import type {
  FileCategory,
  SupportedExtension,
  SupportedMimeType,
} from "./types";

export type DetectedFormat =
  | "jpeg"
  | "png"
  | "webp"
  | "mp4"
  | "webm"
  | "xlsx"
  | "json"
  | "csv";

export type InspectionFailureReason =
  | "EMPTY_CONTENT"
  | "UNRECOGNIZED_CONTENT"
  | "MALFORMED_CONTENT"
  | "CONTENT_MISMATCH"
  | "ACTIVE_XLSX_CONTENT";

export interface ContentInspectionExpectation {
  readonly extension: SupportedExtension;
  readonly category: FileCategory;
  readonly declaredMimeType?: string;
}

export interface DetectedContent {
  readonly format: DetectedFormat;
  readonly category: FileCategory;
  readonly mediaType: SupportedMimeType;
}

export type ContentInspectionResult =
  | { readonly valid: true; readonly detected: DetectedContent }
  | {
      readonly valid: false;
      readonly error: {
        readonly code: "INSPECTION_FAILED" | "MIME_MISMATCH";
        readonly reason: InspectionFailureReason;
        readonly message: string;
      };
    };

interface DetectionSuccess {
  readonly detected: DetectedContent;
}

interface DetectionFailure {
  readonly reason: Exclude<InspectionFailureReason, "CONTENT_MISMATCH">;
  readonly message: string;
}

type Detection = DetectionSuccess | DetectionFailure;
const FORMAT_DETAILS: Readonly<Record<DetectedFormat, DetectedContent>> = Object.freeze({
  jpeg: Object.freeze({ format: "jpeg", category: "photo", mediaType: "image/jpeg" }),
  png: Object.freeze({ format: "png", category: "photo", mediaType: "image/png" }),
  webp: Object.freeze({ format: "webp", category: "photo", mediaType: "image/webp" }),
  mp4: Object.freeze({ format: "mp4", category: "video", mediaType: "video/mp4" }),
  webm: Object.freeze({ format: "webm", category: "video", mediaType: "video/webm" }),
  xlsx: Object.freeze({
    format: "xlsx",
    category: "dataset",
    mediaType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  }),
  json: Object.freeze({ format: "json", category: "dataset", mediaType: "application/json" }),
  csv: Object.freeze({ format: "csv", category: "dataset", mediaType: "text/csv" }),
});

const FORMAT_EXTENSIONS: Readonly<Record<DetectedFormat, readonly SupportedExtension[]>> =
  Object.freeze({
    jpeg: Object.freeze(["jpg", "jpeg"] as const),
    png: Object.freeze(["png"] as const),
    webp: Object.freeze(["webp"] as const),
    mp4: Object.freeze(["mp4"] as const),
    webm: Object.freeze(["webm"] as const),
    xlsx: Object.freeze(["xlsx"] as const),
    json: Object.freeze(["json"] as const),
    csv: Object.freeze(["csv"] as const),
  });

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const WEBM_SIGNATURE = [0x1a, 0x45, 0xdf, 0xa3] as const;
const ZIP_LOCAL_SIGNATURE = [0x50, 0x4b, 0x03, 0x04] as const;
const utf8Decoder = new TextDecoder("utf-8", { fatal: true });
const asciiDecoder = new TextDecoder("ascii", { fatal: true });

function success(format: DetectedFormat): DetectionSuccess {
  return { detected: FORMAT_DETAILS[format] };
}

function failure(
  reason: DetectionFailure["reason"],
  message: string,
): DetectionFailure {
  return { reason, message };
}

function hasBytes(bytes: Uint8Array, offset: number, expected: readonly number[]): boolean {
  return expected.every((value, index) => bytes[offset + index] === value);
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(offset, false);
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint16(offset, true);
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(offset, true);
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return asciiDecoder.decode(bytes.subarray(start, end));
}

function validateJpeg(bytes: Uint8Array): Detection {
  if (bytes.length < 4 || !hasBytes(bytes, 0, [0xff, 0xd8, 0xff])) {
    return failure("MALFORMED_CONTENT", "JPEG signature is invalid.");
  }
  if (!hasBytes(bytes, bytes.length - 2, [0xff, 0xd9])) {
    return failure("MALFORMED_CONTENT", "JPEG end marker is missing.");
  }
  const firstMarker = bytes[3];
  if (firstMarker === 0x00 || firstMarker === 0xff) {
    return failure("MALFORMED_CONTENT", "JPEG marker structure is invalid.");
  }
  return success("jpeg");
}

function validatePng(bytes: Uint8Array): Detection {
  if (bytes.length < 33 || !hasBytes(bytes, 0, PNG_SIGNATURE)) {
    return failure("MALFORMED_CONTENT", "PNG signature or header is invalid.");
  }
  if (readUint32BE(bytes, 8) !== 13 || ascii(bytes, 12, 16) !== "IHDR") {
    return failure("MALFORMED_CONTENT", "PNG IHDR chunk is missing.");
  }
  if (readUint32BE(bytes, 16) === 0 || readUint32BE(bytes, 20) === 0) {
    return failure("MALFORMED_CONTENT", "PNG dimensions must be non-zero.");
  }

  let offset = 8;
  let foundEnd = false;
  while (offset + 12 <= bytes.length) {
    const length = readUint32BE(bytes, offset);
    const end = offset + 12 + length;
    if (end > bytes.length) {
      return failure("MALFORMED_CONTENT", "PNG chunk exceeds content bounds.");
    }
    const type = ascii(bytes, offset + 4, offset + 8);
    if (type === "IEND") {
      foundEnd = length === 0 && end === bytes.length;
      break;
    }
    offset = end;
  }
  return foundEnd
    ? success("png")
    : failure("MALFORMED_CONTENT", "PNG IEND chunk is missing or invalid.");
}
function validateWebp(bytes: Uint8Array): Detection {
  if (
    bytes.length < 20 ||
    ascii(bytes, 0, 4) !== "RIFF" ||
    ascii(bytes, 8, 12) !== "WEBP"
  ) {
    return failure("MALFORMED_CONTENT", "WebP RIFF signature is invalid.");
  }
  if (readUint32LE(bytes, 4) + 8 !== bytes.length) {
    return failure("MALFORMED_CONTENT", "WebP RIFF length is invalid.");
  }

  let offset = 12;
  let foundImageChunk = false;
  while (offset + 8 <= bytes.length) {
    const type = ascii(bytes, offset, offset + 4);
    const length = readUint32LE(bytes, offset + 4);
    const end = offset + 8 + length;
    if (end > bytes.length) {
      return failure("MALFORMED_CONTENT", "WebP chunk exceeds content bounds.");
    }
    foundImageChunk ||= type === "VP8 " || type === "VP8L" || type === "VP8X";
    offset = end + (length % 2);
  }
  return foundImageChunk && offset === bytes.length
    ? success("webp")
    : failure("MALFORMED_CONTENT", "WebP image chunk structure is invalid.");
}

function validateMp4(bytes: Uint8Array): Detection {
  if (bytes.length < 16 || ascii(bytes, 4, 8) !== "ftyp") {
    return failure("MALFORMED_CONTENT", "MP4 ftyp box is missing.");
  }
  const boxSize = readUint32BE(bytes, 0);
  if (boxSize < 16 || boxSize > bytes.length || (boxSize - 16) % 4 !== 0) {
    return failure("MALFORMED_CONTENT", "MP4 ftyp box size is invalid.");
  }
  const majorBrand = ascii(bytes, 8, 12);
  if (!/^[\x20-\x7e]{4}$/.test(majorBrand) || majorBrand.trim().length === 0) {
    return failure("MALFORMED_CONTENT", "MP4 major brand is invalid.");
  }
  return success("mp4");
}

interface EbmlVint {
  readonly length: number;
  readonly value: number;
}

function readEbmlVint(bytes: Uint8Array, offset: number): EbmlVint | undefined {
  const first = bytes[offset];
  if (first === undefined || first === 0) return undefined;
  let marker = 0x80;
  let length = 1;
  while ((first & marker) === 0 && length <= 8) {
    marker >>= 1;
    length += 1;
  }
  if (length > 8 || offset + length > bytes.length) return undefined;
  let value = first & (marker - 1);
  for (let index = 1; index < length; index += 1) {
    value = value * 256 + bytes[offset + index];
  }
  return Number.isSafeInteger(value) ? { length, value } : undefined;
}

function validateWebm(bytes: Uint8Array): Detection {
  if (bytes.length < 8 || !hasBytes(bytes, 0, WEBM_SIGNATURE)) {
    return failure("MALFORMED_CONTENT", "WebM EBML signature is invalid.");
  }
  const headerSize = readEbmlVint(bytes, 4);
  if (!headerSize) {
    return failure("MALFORMED_CONTENT", "WebM EBML header size is invalid.");
  }
  const start = 4 + headerSize.length;
  const end = start + headerSize.value;
  if (end > bytes.length) {
    return failure("MALFORMED_CONTENT", "WebM EBML header exceeds content bounds.");
  }
  for (let offset = start; offset + 3 <= end; offset += 1) {
    if (bytes[offset] !== 0x42 || bytes[offset + 1] !== 0x82) continue;
    const size = readEbmlVint(bytes, offset + 2);
    if (!size) break;
    const valueStart = offset + 2 + size.length;
    const valueEnd = valueStart + size.value;
    if (valueEnd <= end && ascii(bytes, valueStart, valueEnd).toLowerCase() === "webm") {
      return success("webm");
    }
  }
  return failure("MALFORMED_CONTENT", "EBML document type is not WebM.");
}

function decodeUtf8(bytes: Uint8Array): string | undefined {
  try {
    const text = utf8Decoder.decode(bytes);
    return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  } catch {
    return undefined;
  }
}

function validateJson(bytes: Uint8Array): Detection {
  const text = decodeUtf8(bytes);
  if (text === undefined || text.trim().length === 0) {
    return failure("MALFORMED_CONTENT", "JSON must be non-empty UTF-8 text.");
  }
  try {
    JSON.parse(text);
    return success("json");
  } catch {
    return failure("MALFORMED_CONTENT", "JSON syntax is invalid.");
  }
}
function parseCsvRows(text: string): readonly (readonly string[])[] | undefined {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
      continue;
    }
    if (character === '"') {
      if (field.length !== 0) return undefined;
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n" || character === "\r") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      if (character === "\r" && text[index + 1] === "\n") index += 1;
    } else {
      field += character;
    }
  }
  if (quoted) return undefined;
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function validateCsv(bytes: Uint8Array): Detection {
  const text = decodeUtf8(bytes);
  if (
    text === undefined ||
    text.trim().length === 0 ||
    text.includes("\0") ||
    /[\u0001-\u0008\u000b\u000c\u000e-\u001f]/.test(text)
  ) {
    return failure("MALFORMED_CONTENT", "CSV must be non-empty UTF-8 text without binary controls.");
  }
  const rows = parseCsvRows(text);
  if (!rows || rows.length === 0) {
    return failure("MALFORMED_CONTENT", "CSV quoting or row structure is invalid.");
  }
  const width = rows[0].length;
  if (width === 0 || rows.some((row) => row.length !== width)) {
    return failure("MALFORMED_CONTENT", "CSV rows must have a consistent field count.");
  }
  return success("csv");
}

const REQUIRED_XLSX_ENTRIES = Object.freeze([
  "[content_types].xml",
  "_rels/.rels",
  "xl/workbook.xml",
] as const);

const ACTIVE_XLSX_PATHS = Object.freeze([
  /^xl\/vbaproject(?:signature)?\.bin$/,
  /^xl\/activex\//,
  /^xl\/embeddings\//,
  /^xl\/externallinks\//,
  /^customui\//,
  /\.(?:exe|dll|com|scr|msi|jar|js|jse|vbs|vbe|ps1|bat|cmd|hta)$/,
] as const);

function normalizeZipPath(name: string): string | undefined {
  const normalized = name.replace(/\\/g, "/").replace(/^\/+/, "");
  const parts = normalized.split("/");
  if (
    normalized.length === 0 ||
    normalized.includes("\0") ||
    parts.some((part) => part === ".." || part === ".")
  ) {
    return undefined;
  }
  return normalized.toLowerCase();
}

function findEndOfCentralDirectory(bytes: Uint8Array): number {
  const minimum = Math.max(0, bytes.length - 65_557);
  for (let offset = bytes.length - 22; offset >= minimum; offset -= 1) {
    if (readUint32LE(bytes, offset) === 0x06054b50) return offset;
  }
  return -1;
}

function validateXlsx(bytes: Uint8Array): Detection {
  if (bytes.length < 22 || !hasBytes(bytes, 0, ZIP_LOCAL_SIGNATURE)) {
    return failure("MALFORMED_CONTENT", "XLSX ZIP signature is invalid.");
  }
  const eocdOffset = findEndOfCentralDirectory(bytes);
  if (eocdOffset < 0) {
    return failure("MALFORMED_CONTENT", "XLSX central directory is missing.");
  }
  const disk = readUint16LE(bytes, eocdOffset + 4);
  const centralDisk = readUint16LE(bytes, eocdOffset + 6);
  const diskEntries = readUint16LE(bytes, eocdOffset + 8);
  const totalEntries = readUint16LE(bytes, eocdOffset + 10);
  const centralSize = readUint32LE(bytes, eocdOffset + 12);
  const centralOffset = readUint32LE(bytes, eocdOffset + 16);
  const commentLength = readUint16LE(bytes, eocdOffset + 20);
  if (
    disk !== 0 ||
    centralDisk !== 0 ||
    diskEntries !== totalEntries ||
    totalEntries === 0xffff ||
    centralSize === 0xffffffff ||
    centralOffset === 0xffffffff ||
    eocdOffset + 22 + commentLength !== bytes.length ||
    centralOffset + centralSize > eocdOffset
  ) {
    return failure("MALFORMED_CONTENT", "XLSX ZIP layout is unsupported or invalid.");
  }

  const entries = new Set<string>();
  let offset = centralOffset;
  for (let index = 0; index < totalEntries; index += 1) {
    if (offset + 46 > eocdOffset || readUint32LE(bytes, offset) !== 0x02014b50) {
      return failure("MALFORMED_CONTENT", "XLSX central directory entry is invalid.");
    }
    const flags = readUint16LE(bytes, offset + 8);
    const compression = readUint16LE(bytes, offset + 10);
    const nameLength = readUint16LE(bytes, offset + 28);
    const extraLength = readUint16LE(bytes, offset + 30);
    const entryCommentLength = readUint16LE(bytes, offset + 32);
    const externalAttributes = readUint32LE(bytes, offset + 38);
    const localOffset = readUint32LE(bytes, offset + 42);
    const entryEnd = offset + 46 + nameLength + extraLength + entryCommentLength;
    if (entryEnd > eocdOffset || (flags & 0x0001) !== 0 || ![0, 8].includes(compression)) {
      return failure("MALFORMED_CONTENT", "XLSX entry is encrypted or structurally invalid.");
    }
    const unixMode = externalAttributes >>> 16;
    if ((unixMode & 0xf000) === 0xa000) {
      return failure("ACTIVE_XLSX_CONTENT", "XLSX symbolic-link entries are not allowed.");
    }

    let decodedName: string;
    try {
      decodedName = utf8Decoder.decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    } catch {
      return failure("MALFORMED_CONTENT", "XLSX entry name is not valid UTF-8.");
    }
    const name = normalizeZipPath(decodedName);
    if (!name || entries.has(name)) {
      return failure("MALFORMED_CONTENT", "XLSX contains an unsafe or duplicate entry name.");
    }
    if (ACTIVE_XLSX_PATHS.some((pattern) => pattern.test(name))) {
      return failure("ACTIVE_XLSX_CONTENT", "XLSX contains active or embedded package content.");
    }
    if (localOffset + 30 > centralOffset || readUint32LE(bytes, localOffset) !== 0x04034b50) {
      return failure("MALFORMED_CONTENT", "XLSX local entry header is invalid.");
    }
    entries.add(name);
    offset = entryEnd;
  }

  if (offset !== centralOffset + centralSize) {
    return failure("MALFORMED_CONTENT", "XLSX central directory size is inconsistent.");
  }
  if (REQUIRED_XLSX_ENTRIES.some((name) => !entries.has(name))) {
    return failure("MALFORMED_CONTENT", "XLSX required workbook entries are missing.");
  }
  return success("xlsx");
}
function detectBinary(bytes: Uint8Array): Detection | undefined {
  if (hasBytes(bytes, 0, [0xff, 0xd8, 0xff])) return validateJpeg(bytes);
  if (hasBytes(bytes, 0, PNG_SIGNATURE)) return validatePng(bytes);
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") {
    return validateWebp(bytes);
  }
  if (bytes.length >= 8 && ascii(bytes, 4, 8) === "ftyp") return validateMp4(bytes);
  if (hasBytes(bytes, 0, WEBM_SIGNATURE)) return validateWebm(bytes);
  if (hasBytes(bytes, 0, ZIP_LOCAL_SIGNATURE)) return validateXlsx(bytes);
  return undefined;
}

function expectedTextFormat(
  extension: SupportedExtension | undefined,
): "json" | "csv" | undefined {
  return extension === "json" || extension === "csv" ? extension : undefined;
}

function detectContent(bytes: Uint8Array, extension?: SupportedExtension): Detection {
  const binary = detectBinary(bytes);
  if (binary) return binary;

  const expectedText = expectedTextFormat(extension);
  if (expectedText === "json") return validateJson(bytes);
  if (expectedText === "csv") return validateCsv(bytes);

  const json = validateJson(bytes);
  if ("detected" in json) return json;
  const csv = validateCsv(bytes);
  if ("detected" in csv) return csv;
  return failure("UNRECOGNIZED_CONTENT", "Content does not match an allowed file format.");
}

function invalidDetection(detection: DetectionFailure): ContentInspectionResult {
  return {
    valid: false,
    error: {
      code: "INSPECTION_FAILED",
      reason: detection.reason,
      message: detection.message,
    },
  };
}

export function inspectContent(
  content: Uint8Array | ArrayBuffer,
  expectation?: ContentInspectionExpectation,
): ContentInspectionResult {
  const bytes = content instanceof Uint8Array ? content : new Uint8Array(content);
  if (bytes.length === 0) {
    return invalidDetection(failure("EMPTY_CONTENT", "Content is empty."));
  }

  const detection = detectContent(bytes, expectation?.extension);
  if (!("detected" in detection)) return invalidDetection(detection);
  if (!expectation) return { valid: true, detected: detection.detected };

  const { detected } = detection;
  const extensionMatches = FORMAT_EXTENSIONS[detected.format].includes(expectation.extension);
  const categoryMatches = detected.category === expectation.category;
  const declaredMimeType = expectation.declaredMimeType?.trim().toLowerCase();
  const mimeMatches = !declaredMimeType || declaredMimeType === detected.mediaType;
  if (!extensionMatches || !categoryMatches || !mimeMatches) {
    return {
      valid: false,
      error: {
        code: "MIME_MISMATCH",
        reason: "CONTENT_MISMATCH",
        message: "Detected content does not match the allowed extension, category, or media type.",
      },
    };
  }
  return { valid: true, detected };
}

/** Stateless server-side inspector suitable for dependency injection. */
export class ContentInspector {
  inspect(
    content: Uint8Array | ArrayBuffer,
    expectation?: ContentInspectionExpectation,
  ): ContentInspectionResult {
    return inspectContent(content, expectation);
  }
}
