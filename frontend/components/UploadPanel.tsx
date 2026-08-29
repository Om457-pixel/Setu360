"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Hash,
  ImageIcon,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  Video,
  X,
} from "lucide-react";
import {
  createInitialUploadState,
  isActiveTransferStatus,
  uploadReducer,
  type UploadEvent,
  type UploadIdentity,
  type UploadState,
} from "@/lib/upload/machine";
import { sanitizeFilename } from "@/lib/upload/filename";
import { UPLOAD_POLICY } from "@/lib/upload/policy";
import {
  countUnicodeCodePoints,
  selectSingleFile,
  validateDescription,
  validateFile,
} from "@/lib/upload/validation";
import type {
  FileCategory,
  SupportedExtension,
  UploadReceipt,
} from "@/lib/upload/types";
import {
  ACCEPT_ATTRIBUTE,
  CATEGORY_GUIDANCE,
  formatBytes,
  summarizeDataset,
  walkFile,
  type DatasetSummary,
} from "@/lib/upload/preview";

const categoryIcon: Record<FileCategory, React.ReactNode> = {
  dataset: <FileSpreadsheet size={16} />,
  photo: <ImageIcon size={16} />,
  video: <Video size={16} />,
};

const categoryTone: Record<FileCategory, string> = {
  dataset: "border-blue-200 bg-blue-50 text-blue-700",
  photo: "border-violet-200 bg-violet-50 text-violet-700",
  video: "border-amber-200 bg-amber-50 text-amber-700",
};

const STATUS_LABEL: Record<string, string> = {
  idle: "Waiting for a file",
  validating: "Checking the file against the upload policy",
  invalid: "The selection does not meet the upload policy",
  ready: "Ready to verify",
  demo_uploading: "Reading and fingerprinting the file",
  demo_completed: "Verification complete",
  failed: "Verification failed",
  canceled: "Canceled",
};

type Reducer = (state: UploadState<File>, event: UploadEvent<File>) => UploadState<File>;

export default function UploadPanel() {
  const [state, dispatch] = useReducer(
    uploadReducer as Reducer,
    createInitialUploadState<File>(),
  );
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dataset, setDataset] = useState<DatasetSummary | null>(null);
  const [checksum, setChecksum] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const descriptionErrors = useMemo(
    () => validateDescription(state.description),
    [state.description],
  );
  const descriptionCount = countUnicodeCodePoints(state.description);
  const active = isActiveTransferStatus(state.status);
  const errors = [...state.errors, ...descriptionErrors];

  /* ----------------------------- selection ----------------------------- */

  const openPicker = () => inputRef.current?.click();

  const handleFiles = useCallback(
    (list: FileList | File[] | null) => {
      const files = list ? Array.from(list) : [];
      const selection = selectSingleFile(files);
      if (!selection.file) {
        setSelectionError(selection.errors[0]?.message ?? null);
        return;
      }
      setSelectionError(null);
      setChecksum(null);
      dispatch({ type: "RESET" });
      dispatch({ type: "SELECT_FILE", file: selection.file });
    },
    [],
  );

  const clearSelection = () => {
    setSelectionError(null);
    setChecksum(null);
    setDataset(null);
    dispatch({ type: "RESET" });
    if (inputRef.current) inputRef.current.value = "";
  };

  /* ----------------------------- validation ---------------------------- */

  useEffect(() => {
    if (state.status !== "validating" || !state.file) return;
    const { name, size, type } = state.file;
    const result = validateFile({ name, size, type }, state.description);
    if (result.valid && result.category && result.normalizedExtension) {
      dispatch({
        type: "VALIDATION_SUCCEEDED",
        category: result.category,
        normalizedExtension: result.normalizedExtension,
      });
      return;
    }
    dispatch({ type: "VALIDATION_FAILED", errors: result.errors });
  }, [state.status, state.file, state.description]);

  useEffect(() => {
    const file = state.file;
    if (!file || (state.category !== "photo" && state.category !== "video")) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [state.file, state.category]);

  useEffect(() => {
    const file = state.file;
    const extension = state.normalizedExtension;
    if (!file || state.category !== "dataset" || !extension) {
      setDataset(null);
      return;
    }
    let live = true;
    summarizeDataset(file, extension)
      .then((summary) => {
        if (live) setDataset(summary);
      })
      .catch(() => {
        if (live) setDataset(null);
      });
    return () => {
      live = false;
    };
  }, [state.file, state.category, state.normalizedExtension]);

  /* ------------------------------ transfer ----------------------------- */

  const run = useCallback(
    async (
      identity: UploadIdentity,
      file: File,
      category: FileCategory,
      extension: SupportedExtension,
    ) => {
      const controller = new AbortController();
      abortRef.current = controller;
      setChecksum(null);
      try {
        const result = await walkFile(file, {
          signal: controller.signal,
          onProgress: (loadedBytes) =>
            dispatch({
              type: "PROGRESS",
              progress: {
                loadedBytes,
                totalBytes: file.size,
                percentage:
                  file.size === 0
                    ? 0
                    : Math.min(100, Math.round((loadedBytes / file.size) * 100)),
              },
            }),
        });
        setChecksum(result.checksum ?? null);
        const receipt: UploadReceipt = {
          submissionId: identity.submissionId,
          idempotencyKey: identity.idempotencyKey,
          safeDisplayName: sanitizeFilename(file.name, extension),
          category,
          mediaType: file.type,
          sizeBytes: file.size,
          completedAt: new Date().toISOString(),
          objectId: `local:${identity.submissionId}`,
          persistence: "none",
          status: "demo_completed",
        };
        dispatch({ type: "DEMO_COMPLETED", receipt });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          dispatch({ type: "CANCELED" });
          return;
        }
        dispatch({
          type: "FAILED",
          error: {
            code: "TRANSFER_FAILED",
            message: "The file could not be read completely. Please retry.",
            field: "submission",
            retryable: true,
          },
        });
      } finally {
        abortRef.current = null;
      }
    },
    [],
  );

  const submit = async () => {
    if (
      state.status !== "ready" ||
      !state.file ||
      !state.category ||
      !state.normalizedExtension ||
      descriptionErrors.length > 0
    ) {
      return;
    }
    const identity: UploadIdentity = {
      submissionId: crypto.randomUUID(),
      idempotencyKey: crypto.randomUUID(),
    };
    dispatch({ type: "SUBMIT_DEMO", identity });
    await run(identity, state.file, state.category, state.normalizedExtension);
  };

  const retry = async () => {
    if (
      state.status !== "failed" ||
      !state.identity ||
      !state.file ||
      !state.category ||
      !state.normalizedExtension
    ) {
      return;
    }
    const { identity, file, category, normalizedExtension } = state;
    dispatch({ type: "RETRY" });
    await run(identity, file, category, normalizedExtension);
  };

  const cancel = () => abortRef.current?.abort();

  /* ------------------------------- render ------------------------------ */

  const receipt = state.receipt;
  const percentage = state.progress?.percentage ?? 0;

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-[15px] font-semibold text-bright">
              <Upload size={16} className="text-brand" /> Upload a dataset, photo or video
            </h2>
            <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-dim-2">
              One file per submission. Setu360 checks the extension, declared media type
              and size against the ingestion policy, then fingerprints the file so the
              value can be matched later in Data Integrity.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-700">
            <ShieldCheck size={12} /> Stays in this browser
          </span>
        </div>

        <dl className="mt-4 grid gap-2.5 sm:grid-cols-3">
          {CATEGORY_GUIDANCE.map((guide) => (
            <div
              key={guide.category}
              className="rounded-xl border border-line bg-panel/60 px-3.5 py-3"
            >
              <dt className="flex items-center gap-2 text-[12px] font-semibold text-bright">
                {categoryIcon[guide.category]} {guide.label}
              </dt>
              <dd className="mt-1.5 font-mono text-[10.5px] text-dim-2">
                {guide.extensions.map((extension) => `.${extension}`).join("  ")}
              </dd>
              <dd className="mt-1 text-[10.5px] text-dim-3">
                up to {formatBytes(guide.maxBytes)}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="card p-5">
        {/* dropzone */}
        <div
          onDragOver={(event) => {
            event.preventDefault();
            if (!active) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            if (!active) handleFiles(event.dataTransfer.files);
          }}
          className={`rounded-xl border-2 border-dashed px-5 py-8 text-center transition ${
            dragging ? "border-brand bg-blue-50/70" : "border-line-2 bg-panel/40"
          }`}
        >
          <Upload size={22} className="mx-auto text-dim-3" />
          <p className="mt-2.5 text-[13px] font-semibold text-bright">
            Drag a file here, or choose one
          </p>
          <p className="mt-1 text-[11.5px] text-dim-2">
            CSV, JSON, XLSX, JPG, PNG, WebP, MP4 or WebM
          </p>
          <button
            type="button"
            onClick={openPicker}
            disabled={active}
            className="btn btn-accent btn-sm mt-3.5 disabled:opacity-50"
          >
            <Upload size={13} /> Choose file
          </button>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT_ATTRIBUTE}
            onChange={(event) => handleFiles(event.target.files)}
            className="sr-only"
            aria-label="Choose a dataset, photo or video to upload"
          />
        </div>

        {/* selection summary */}
        {state.file && (
          <div className="mt-4 rounded-xl border border-line bg-panel-2 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-bright">
                  {state.file.name}
                </p>
                <p className="mt-1 text-[11.5px] text-dim-2">
                  {formatBytes(state.file.size)} ·{" "}
                  <span className="font-mono">{state.file.type || "unknown type"}</span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                {state.category && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${
                      categoryTone[state.category]
                    }`}
                  >
                    {categoryIcon[state.category]} {state.category}
                  </span>
                )}
                <button
                  type="button"
                  onClick={clearSelection}
                  disabled={active}
                  aria-label="Remove selected file"
                  className="grid h-8 w-8 place-items-center rounded-lg text-dim-2 transition hover:bg-panel hover:text-bright disabled:opacity-40"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            {dataset && (
              <p className="mt-3 rounded-lg bg-panel px-3 py-2 text-[11.5px] text-dim">
                {dataset.headline}
                {dataset.detail && (
                  <span className="mt-0.5 block font-mono text-[10.5px] text-dim-3">
                    {dataset.detail}
                  </span>
                )}
              </p>
            )}

            {previewUrl && state.category === "photo" && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt={`Preview of ${state.file.name}`}
                className="mt-3 max-h-56 w-auto rounded-lg border border-line object-contain"
              />
            )}
            {previewUrl && state.category === "video" && (
              <video
                src={previewUrl}
                controls
                className="mt-3 max-h-56 w-full rounded-lg border border-line"
              />
            )}
          </div>
        )}

        {/* description */}
        <div className="mt-4">
          <label
            htmlFor="upload-description"
            className="block text-[12px] font-semibold text-bright"
          >
            Description <span className="font-normal text-dim-3">(optional)</span>
          </label>
          <textarea
            id="upload-description"
            value={state.description}
            onChange={(event) =>
              dispatch({ type: "SET_DESCRIPTION", description: event.target.value })
            }
            disabled={active}
            rows={3}
            aria-describedby="upload-description-count"
            aria-invalid={descriptionErrors.length > 0}
            className="field mt-1.5 w-full disabled:opacity-60"
            placeholder="What does this file record? Cycle, ULB, sector, collection method…"
          />
          <p
            id="upload-description-count"
            className={`mt-1 text-[10.5px] ${
              descriptionErrors.length > 0 ? "text-rose-600" : "text-dim-3"
            }`}
          >
            {descriptionCount} / {UPLOAD_POLICY.maxDescriptionCodePoints} characters
          </p>
        </div>

        {/* errors */}
        {(errors.length > 0 || selectionError) && (
          <ul role="alert" className="mt-3 space-y-1.5">
            {selectionError && (
              <li className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] text-rose-900">
                <AlertTriangle size={14} className="mt-0.5 flex-none text-rose-600" />
                {selectionError}
              </li>
            )}
            {errors.map((error) => (
              <li
                key={error.code}
                className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11.5px] text-rose-900"
              >
                <AlertTriangle size={14} className="mt-0.5 flex-none text-rose-600" />
                {error.message}
              </li>
            ))}
          </ul>
        )}

        {/* progress */}
        {active && (
          <div className="mt-4">
            <div className="flex items-center justify-between text-[11.5px] text-dim-2">
              <span>Reading file…</span>
              <span className="font-mono">{percentage}%</span>
            </div>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percentage}
              aria-label="File verification progress"
              className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-panel"
            >
              <div
                className="h-full rounded-full bg-brand transition-[width] duration-200"
                style={{ width: `${percentage}%` }}
              />
            </div>
          </div>
        )}

        {/* status + actions */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={submit}
            disabled={state.status !== "ready" || descriptionErrors.length > 0}
            className="btn btn-accent btn-sm disabled:opacity-50"
          >
            <ShieldCheck size={13} /> Verify and stage file
          </button>
          {active && (
            <button type="button" onClick={cancel} className="btn btn-line btn-sm">
              <X size={13} /> Cancel
            </button>
          )}
          {state.status === "failed" && (
            <button type="button" onClick={retry} className="btn btn-line btn-sm">
              <RotateCcw size={13} /> Retry
            </button>
          )}
          {(state.status === "demo_completed" ||
            state.status === "canceled" ||
            state.status === "failed") && (
            <button type="button" onClick={clearSelection} className="btn btn-line btn-sm">
              <RotateCcw size={13} /> Start over
            </button>
          )}
          <p aria-live="polite" className="text-[11.5px] text-dim-2">
            {STATUS_LABEL[state.status] ?? state.status}
          </p>
        </div>
      </div>

      {/* receipt */}
      {receipt && (
        <div className="card p-5">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-bright">
            <CheckCircle2 size={16} className="text-emerald-600" /> Verification receipt
          </h2>
          <p className="mt-1 text-[11.5px] leading-relaxed text-dim-2">
            The file passed the ingestion policy. Bytes were never transmitted, so nothing
            is stored on the server yet.
          </p>
          <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <Row label="File" value={receipt.safeDisplayName} />
            <Row label="Category" value={receipt.category} />
            <Row label="Size" value={formatBytes(receipt.sizeBytes)} />
            <Row label="Declared media type" value={receipt.mediaType || "unknown"} mono />
            <Row label="Submission ID" value={receipt.submissionId} mono />
            <Row
              label="Verified at"
              value={new Date(receipt.completedAt).toLocaleString()}
            />
            <Row
              label="Retention"
              value="Not persisted — durable storage is not configured"
            />
            <Row
              label="SHA-256"
              value={checksum ?? "Skipped for large media"}
              mono
              icon={<Hash size={12} className="text-dim-3" />}
            />
          </dl>
        </div>
      )}
    </div>
  );
}

function Row({
  label,
  value,
  mono = false,
  icon,
}: {
  label: string;
  value: string;
  mono?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-dim-2">
        {icon}
        {label}
      </dt>
      <dd
        className={`mt-1 break-all text-[12px] text-bright ${mono ? "font-mono text-[11px]" : ""}`}
      >
        {value}
      </dd>
    </div>
  );
}
