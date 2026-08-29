import { POLICY_ENTRIES } from "./policy";
import type { FileCategory, PolicyEntry } from "./types";

/** Chunk size used when walking a file so progress stays responsive. */
const CHUNK_BYTES = 1_048_576;

/** Files above this size skip checksumming so we never buffer large media. */
export const CHECKSUM_MAX_BYTES = 12_000_000;

export interface CategoryGuidance {
  readonly category: FileCategory;
  readonly label: string;
  readonly extensions: readonly string[];
  readonly maxBytes: number;
}

const CATEGORY_LABEL: Record<FileCategory, string> = {
  dataset: "Dataset",
  photo: "Photo",
  video: "Video",
};

function mergeEntries(entries: readonly PolicyEntry[]): CategoryGuidance[] {
  const byCategory = new Map<FileCategory, CategoryGuidance>();
  for (const entry of entries) {
    const existing = byCategory.get(entry.category);
    if (existing) {
      byCategory.set(entry.category, {
        ...existing,
        extensions: [...existing.extensions, ...entry.extensions],
      });
      continue;
    }
    byCategory.set(entry.category, {
      category: entry.category,
      label: CATEGORY_LABEL[entry.category],
      extensions: [...entry.extensions],
      maxBytes: entry.maxBytes,
    });
  }
  return [...byCategory.values()];
}

/** One row per category with its accepted extensions and byte ceiling. */
export const CATEGORY_GUIDANCE: readonly CategoryGuidance[] = mergeEntries(POLICY_ENTRIES);

/** `accept` attribute value covering every supported extension and media type. */
export const ACCEPT_ATTRIBUTE = POLICY_ENTRIES.flatMap((entry) => [
  ...entry.extensions.map((extension) => `.${extension}`),
  ...entry.declaredMimeTypes,
]).join(",");

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1000) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1000;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${value.toFixed(value < 10 ? 1 : 0)} ${units[unit]}`;
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export interface WalkResult {
  /** Lowercase hex SHA-256, omitted when the file is too large to buffer. */
  readonly checksum?: string;
  readonly bytesRead: number;
}

/**
 * Reads a file in chunks so the caller can report honest progress. Chunks are
 * only retained (for checksumming) when the file is small enough to buffer.
 */
export async function walkFile(
  file: File,
  options: {
    readonly signal?: AbortSignal;
    readonly onProgress?: (loadedBytes: number) => void;
  } = {},
): Promise<WalkResult> {
  const { signal, onProgress } = options;
  const shouldChecksum =
    file.size <= CHECKSUM_MAX_BYTES && typeof crypto?.subtle?.digest === "function";
  const chunks: Uint8Array[] = [];
  let bytesRead = 0;

  for (let offset = 0; offset < file.size; offset += CHUNK_BYTES) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const slice = file.slice(offset, Math.min(offset + CHUNK_BYTES, file.size));
    const buffer = await slice.arrayBuffer();
    if (shouldChecksum) chunks.push(new Uint8Array(buffer));
    bytesRead += buffer.byteLength;
    onProgress?.(bytesRead);
    // Yield so the progress bar paints between chunks.
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  if (!shouldChecksum) return { bytesRead };

  const combined = new Uint8Array(bytesRead);
  let cursor = 0;
  for (const chunk of chunks) {
    combined.set(chunk, cursor);
    cursor += chunk.byteLength;
  }
  const digest = await crypto.subtle.digest("SHA-256", combined);
  return { checksum: toHex(digest), bytesRead };
}

export interface DatasetSummary {
  readonly kind: "csv" | "json" | "spreadsheet";
  readonly headline: string;
  readonly detail?: string;
}

const TEXT_SAMPLE_BYTES = 65_536;

/** Reads a small head sample and describes the dataset without executing it. */
export async function summarizeDataset(
  file: File,
  extension: string,
): Promise<DatasetSummary | null> {
  if (extension === "xlsx") {
    return {
      kind: "spreadsheet",
      headline: "Excel workbook",
      detail: "Sheet contents are read after the file reaches the review queue.",
    };
  }

  if (extension === "csv") {
    const sample = await file.slice(0, TEXT_SAMPLE_BYTES).text();
    const lines = sample.split(/\r?\n/).filter((line) => line.trim().length > 0);
    const header = lines[0]?.split(",").map((cell) => cell.trim()) ?? [];
    const truncated = file.size > TEXT_SAMPLE_BYTES;
    return {
      kind: "csv",
      headline: `${header.length} column${header.length === 1 ? "" : "s"} · ${
        lines.length - 1 < 0 ? 0 : lines.length - 1
      }${truncated ? "+" : ""} data row${lines.length - 1 === 1 ? "" : "s"}`,
      detail: header.slice(0, 6).join(" · ") || undefined,
    };
  }

  if (extension === "json") {
    const sample = await file.slice(0, TEXT_SAMPLE_BYTES).text();
    if (file.size > TEXT_SAMPLE_BYTES) {
      return { kind: "json", headline: "JSON document", detail: "Head sample only." };
    }
    try {
      const parsed: unknown = JSON.parse(sample);
      if (Array.isArray(parsed)) {
        return {
          kind: "json",
          headline: `JSON array · ${parsed.length} item${parsed.length === 1 ? "" : "s"}`,
        };
      }
      if (parsed && typeof parsed === "object") {
        const keys = Object.keys(parsed as Record<string, unknown>);
        return {
          kind: "json",
          headline: `JSON object · ${keys.length} key${keys.length === 1 ? "" : "s"}`,
          detail: keys.slice(0, 6).join(" · ") || undefined,
        };
      }
      return { kind: "json", headline: "JSON scalar value" };
    } catch {
      return {
        kind: "json",
        headline: "JSON could not be parsed",
        detail: "The file will be rejected by the review queue.",
      };
    }
  }

  return null;
}
