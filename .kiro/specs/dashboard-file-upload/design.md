# Design Document: Dashboard File Upload

## Overview

This feature adds an `Upload` button immediately after `Compare` in `frontend/app/dashboard/page.tsx`. The button opens a TypeScript/React modal that accepts one CSV, JSON, XLSX, JPEG, PNG, WebP, MP4, or WebM file, an optional 500-character description, and exposes validation, progress, cancel, retry, reset, and receipt states.

Production transfer uses a private durable object-store adapter. The first adapter uses Vercel Blob client uploads so files up to 100 MB travel directly from the browser to object storage rather than through a Vercel Function request body. Server routes authenticate the actor, issue narrowly bounded upload intents, finalize content inspection, and write a receipt sidecar. When durable credentials are absent, an explicitly enabled non-production demo adapter validates locally, simulates progress, and never transmits or persists file bytes.

### Research Findings and Decisions

- The current dashboard is a Next.js 16 client page written in strict TypeScript; it already imports the Lucide `Upload` icon and uses shared `.btn`, `.field`, and responsive Tailwind utilities. The feature should preserve those conventions.
- The repository has no frontend test runner, Blob SDK, or authentication provider. The implementation therefore introduces adapters instead of embedding provider-specific behavior in the dialog and fails closed in production until an administrator authorizer is configured.
- Vercel recommends browser-to-Blob client uploads for files larger than 4.5 MB. Client uploads use a server callback to issue restricted authorization, while progress callbacks and abort signals support the requested controls: [Client Uploads with Vercel Blob](https://vercel.com/docs/vercel-blob/client-upload) and [Vercel Blob examples](https://vercel.com/docs/vercel-blob/examples).
- Uploaded administrative content should use private storage; private stores require authenticated operations and do not expose public object URLs: [Private Storage](https://vercel.com/docs/vercel-blob/private-storage) and [Vercel Blob security](https://vercel.com/docs/vercel-blob/security).
- Vercel function-local disk is not authoritative storage. The design persists accepted bytes and receipt sidecars through `UploadStorage`, with Vercel Blob as the production implementation.

Content from linked sources was rephrased for compliance with licensing restrictions.

### Goals

- Add a prominent dashboard upload entry without changing existing filters or Compare behavior.
- Enforce a single source of truth for category, extension, MIME, and size policy in browser and server code.
- Preserve an accessible, responsive state machine across selection, transfer, failure, cancellation, demo completion, and durable success.
- Keep untrusted bytes private, inert, and outside runtime-local filesystems.
- Make provider, authentication, and demo behavior replaceable and testable.

### Non-Goals

- Parsing uploaded datasets into Setu360 observations or recalculating scores.
- Publishing media, malware scanning, transcoding, upload history, review queues, or retention administration.
- Building a production identity provider; the feature consumes an `UploadAuthorizer` boundary and disables production upload if no provider is configured.

## Architecture

```mermaid
flowchart LR
    D[Dashboard page] --> UI[UploadDialog]
    UI --> P[Shared policy and validator]
    UI --> CFG[GET upload configuration]
    UI -->|production| I[POST upload intent]
    I --> A[UploadAuthorizer]
    I --> B[Vercel Blob token route]
    UI -->|direct bytes + progress| S[(Private Vercel Blob)]
    UI --> F[POST finalize]
    F --> A
    F --> X[ContentInspector]
    X --> S
    F --> R[Receipt sidecar]
    R --> S
    UI -->|explicit non-production| DEMO[Local demo adapter]
```

### Layering

1. **Presentation layer**: dashboard trigger and `UploadDialog`; no storage credentials or provider-specific logic.
2. **Domain layer**: pure policy, classification, validation, sanitization, progress normalization, and reducer/state machine functions shared where safe.
3. **Client transfer layer**: `ProductionUploadClient` wraps the Blob client SDK; `DemoUploadClient` simulates bounded monotonic progress without reading or transmitting file contents.
4. **Server boundary**: Next.js Route Handlers expose configuration, intent/token issuance, finalization, and cancellation cleanup. Every production mutation calls `UploadAuthorizer`.
5. **Infrastructure layer**: `UploadStorage` and `ContentInspector` isolate private Vercel Blob operations and allow deterministic in-memory fakes in tests.

### Deployment Modes

| Condition | Effective mode | Behavior |
|---|---|---|
| Blob credentials and authorizer configured | `production` | Authenticated direct upload, server inspection, durable receipt |
| Explicit demo flag and non-production runtime | `demo` | Local validation and simulation; zero-byte transmission and no persistence |
| Production missing storage or auth | `disabled` | Upload action disabled; configuration error shown |
| Non-production without explicit demo flag | `disabled` | Fail closed to prevent accidental mock success |

Mode is computed server-side and returned as non-secret capability data. The client never receives `BLOB_READ_WRITE_TOKEN` or authorization-provider secrets.

### Upload Sequence

```mermaid
sequenceDiagram
    actor Admin
    participant UI as UploadDialog
    participant API as Upload routes
    participant Auth as UploadAuthorizer
    participant Blob as Private storage
    Admin->>UI: Select one file and optional description
    UI->>UI: Classify and validate locally
    UI->>API: Create intent with metadata and idempotency key
    API->>Auth: Authenticate and authorize
    Auth-->>API: Actor
    API-->>UI: Server key, restrictions, expiring intent
    UI->>Blob: Direct client upload
    Blob-->>UI: Monotonic progress and object reference
    UI->>API: Finalize intent and object reference
    API->>Auth: Reauthorize actor
    API->>Blob: Read format-specific bytes
    API->>API: Detect MIME and validate content
    alt valid and receipt persisted
        API->>Blob: Persist private receipt sidecar
        API-->>UI: Succeeded receipt
    else invalid or persistence failure
        API->>Blob: Delete unfinalized object
        API-->>UI: Typed failure
    end
```
## Components and Interfaces

### Dashboard Integration

`frontend/app/dashboard/page.tsx` owns `isUploadOpen`, renders the accent `Upload` button after Compare, and lazy-renders `UploadDialog`. The current unused `Upload` icon import becomes the trigger icon. The page passes the trigger ref so focus returns after close. Existing overview loading and error states must not make the upload capability unreachable once the dashboard action row renders; configuration loading can independently disable the button.

### `UploadDialog`

Proposed files:

- `frontend/components/upload/UploadDialog.tsx`: semantic modal, focus trap, dropzone, form, progress, controls, privacy copy, and receipt.
- `frontend/components/upload/FileSummary.tsx`: selected-file and validation presentation.
- `frontend/components/upload/UploadReceiptView.tsx`: durable/demo receipt rendering.
- `frontend/components/upload/useUploadController.ts`: reducer orchestration, abort controller lifecycle, retries, and live announcements.

The modal uses `role="dialog"`, `aria-modal="true"`, a labeled heading, error associations, a `role="progressbar"`, and a polite live region. Pointer drop is additive to an ordinary labeled file input. At widths from 320 px, the dialog uses a near-full viewport sheet; at larger widths it uses a centered panel. Primary actions stack on narrow screens. Body scroll is locked while open, and dialog content scrolls vertically when needed.

### Shared Upload Domain

Proposed files under `frontend/lib/upload/`:

```ts
export type FileCategory = "dataset" | "photo" | "video";
export type UploadMode = "production" | "demo" | "disabled";

export interface PolicyEntry {
  category: FileCategory;
  extensions: readonly string[];
  declaredMimeTypes: readonly string[];
  maxBytes: number;
}

export interface ValidationResult {
  valid: boolean;
  category?: FileCategory;
  normalizedExtension?: string;
  errors: UploadError[];
}

export interface UploadClient {
  upload(input: UploadClientInput): Promise<UploadReceipt>;
  cancel(): Promise<void>;
}
```

`policy.ts` contains immutable policy entries. `validation.ts` performs deterministic extension normalization, one-file enforcement, zero/size checks, declared MIME compatibility, and 500-code-point description validation. Errors are sorted by stable priority: count, extension, empty, size, declared MIME, description. Browser validation improves feedback; the server repeats every security-relevant check.

`filename.ts` extracts the last path-like segment, removes control and bidi-control characters, normalizes Unicode, collapses whitespace, strips reserved/traversal-only names, bounds display length, and falls back to `upload.<allowed-extension>`. The storage key is generated from server-controlled namespace, actor scope, UUID, and allowlisted extension; the display name never controls a key path.

`machine.ts` defines the only permitted transitions:

```text
closed -> idle
idle -> validating -> ready | invalid
ready -> authorizing -> uploading | failed
uploading -> finalizing | canceled | failed
finalizing -> succeeded | failed
ready -> demo_uploading -> demo_completed | canceled | failed
failed -> authorizing | demo_uploading | idle
succeeded | demo_completed | canceled -> idle | closed
```

Terminal success cannot be reached from client progress alone. `succeeded` requires a server receipt; `demo_completed` is visibly non-durable. Progress is clamped to `[0,total]` and normalized with `max(previous, incoming)`.

### Server Routes

Proposed Route Handlers under `frontend/app/api/uploads/`:

- `config/route.ts` (`GET`): returns mode, supported policy, authentication availability, and privacy text; no secrets.
- `intent/route.ts` (`POST`): authenticates, authorizes, repeats metadata validation, creates an expiring signed intent and server-generated key.
- `route.ts` (`POST`): integrates the Blob client-upload callback, checks the signed intent and current actor, and restricts pathname, content types, and maximum bytes.
- `finalize/route.ts` (`POST`): reauthorizes, verifies object/key/size/content, writes a receipt sidecar idempotently, and returns the receipt.
- `cancel/route.ts` (`POST`): reauthorizes and deletes an unfinalized object scoped to the actor and intent.

All error responses use a stable `{ code, message, field?, retryable }` envelope and generic 5xx messages. Routes set `Cache-Control: no-store`. Authorization tokens expire quickly and bind actor, submission ID, object key, category, maximum bytes, and declared MIME allowlist.

### Authorization Boundary

```ts
export interface UploadActor {
  id: string;
  roles: readonly string[];
}

export interface UploadAuthorizer {
  authorize(request: Request, permission: "upload:create" | "upload:finalize" | "upload:cancel"):
    Promise<UploadActor | null>;
}
```

The default production adapter returns `null` until an actual session/API-key/SSO adapter is configured. Configuration must never infer administrator status from client-provided headers. Demo mode is allowed only when an explicit flag is true and `NODE_ENV !== "production"`.

### Storage and Inspection

```ts
export interface UploadStorage {
  createClientUploadToken(intent: UploadIntent): Promise<ClientUploadGrant>;
  stat(key: string): Promise<StoredObjectMetadata | null>;
  readRange(key: string, start: number, end: number): Promise<Uint8Array>;
  readAll(key: string, maxBytes: number): Promise<Uint8Array>;
  putReceipt(receipt: UploadReceipt): Promise<void>;
  getReceipt(submissionId: string): Promise<UploadReceipt | null>;
  delete(key: string): Promise<void>;
}
```

`VercelBlobUploadStorage` uses private Blob access. Object reads remain server-side. `InMemoryUploadStorage` exists only in automated tests; demo UI does not use it.

`ContentInspector` checks actual structure without executing content:

- JPEG, PNG, WebP: magic bytes and container signature.
- MP4: ISO base media `ftyp` box; WebM: EBML/WebM document signature.
- XLSX: ZIP structure plus required XLSX entries; macro-bearing or executable package entries are rejected or retained inert according to the defined allowlist, never evaluated.
- JSON: UTF-8 decode and full parse within the 10 MB policy limit.
- CSV: UTF-8 text checks, absence of binary NUL content, and parseable delimited rows. Formula-like cells remain plain unexecuted bytes.

The inspector returns a detected MIME and category or a typed rejection. If inspection or receipt persistence fails, finalization deletes the unfinalized object on a best-effort basis and never returns `succeeded`. Cleanup failure is logged with the submission ID but does not expose the object token.

### Demo Client

`DemoUploadClient` receives only metadata (`name`, `size`, `type`, category) after local validation. It does not call `arrayBuffer`, `stream`, `fetch`, storage APIs, or server routes. A cancellable timer emits monotonic synthetic progress and returns a `demo_completed` receipt with a local UUID and `persistence: "none"`.

## Data Models

```ts
export interface UploadIntent {
  submissionId: string;
  idempotencyKey: string;
  actorId: string;
  storageKey: string;
  safeDisplayName: string;
  category: FileCategory;
  declaredMimeType: string;
  expectedBytes: number;
  description?: string;
  expiresAt: string;
}

export type UploadStatus =
  | "idle" | "validating" | "invalid" | "ready"
  | "authorizing" | "uploading" | "finalizing"
  | "succeeded" | "demo_uploading" | "demo_completed"
  | "failed" | "canceled";

export interface UploadProgress {
  loadedBytes: number;
  totalBytes: number;
  percentage: number;
}

export interface UploadReceipt {
  submissionId: string;
  idempotencyKey: string;
  safeDisplayName: string;
  category: FileCategory;
  mediaType: string;
  sizeBytes: number;
  completedAt: string; // ISO 8601 UTC
  actorId?: string;    // production receipt only; not rendered unless needed
  objectId: string;
  persistence: "durable" | "none";
  status: "succeeded" | "demo_completed";
}

export interface UploadError {
  code:
    | "TOO_MANY_FILES" | "UNSUPPORTED_EXTENSION" | "EMPTY_FILE"
    | "FILE_TOO_LARGE" | "MIME_MISMATCH" | "DESCRIPTION_TOO_LONG"
    | "UNAUTHENTICATED" | "FORBIDDEN" | "STORAGE_DISABLED"
    | "TRANSFER_FAILED" | "INSPECTION_FAILED" | "CLEANUP_FAILED";
  message: string;
  field?: "file" | "description" | "submission";
  retryable: boolean;
}
```

### Persistence Layout

```text
private/uploads/{actor-scope}/{yyyy-mm}/{submission-uuid}.{allowlisted-ext}
private/upload-receipts/{submission-uuid}.json
```

The receipt sidecar is the idempotency record. Finalization first checks for an existing receipt by submission ID and returns the equivalent receipt for a matching actor/key; conflicting reuse is rejected. Receipt time is server-generated UTC. UI formatting uses the browser locale while retaining the ISO value in semantic markup.
## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Redundancy Reflection

The prework identified overlapping properties for each extension group, each size limit, and each receipt field. Those checks are consolidated into category-partition, policy-boundary, and receipt-completeness properties. Reset and active-transfer event blocking are combined as state-machine invariants. MIME mismatch, unsupported extension priority, zero-byte handling, and submit gating remain one validation-model property because independent versions would duplicate the same validator oracle. Provider behavior, route wiring, accessibility, and layout remain example or integration tests rather than artificial universal properties.

### Property 1: Selection cardinality

For all file lists, selection produces one pending file exactly when the list contains one file; every list containing more than one file produces `TOO_MANY_FILES` and no submittable selection.

**Validates: Requirements 2.1, 2.3**

### Property 2: Unicode description boundary

For all Unicode descriptions, description validation succeeds exactly when the Unicode code-point count is at most 500.

**Validates: Requirements 2.5**

### Property 3: Upload state invariants

For all reachable upload states and event sequences, reset returns the canonical initial state, and replacement or duplicate-submit events leave the active file and transfer identity unchanged while transfer or finalization is active.

**Validates: Requirements 2.6, 4.8**

### Property 4: Policy classification is a total disjoint partition

For all extension and declared-media-type pairs allowed by the Upload_Policy, classification returns exactly one category: CSV/JSON/XLSX map to Dataset, JPEG/PNG/WebP map to Photo, and MP4/WebM map to Video.

**Validates: Requirements 3.1, 3.2, 3.3, 3.7**

### Property 5: Category size boundaries

For all supported categories and byte counts `n`, size validation succeeds exactly when `0 < n <= limit(category)`, where Dataset and Photo limits are 10,000,000 bytes and the Video limit is 100,000,000 bytes.

**Validates: Requirements 3.4, 3.5, 3.6, 3.10, 3.11**

### Property 6: Validation model and submit gating

For all generated file metadata, the validator orders unsupported-extension errors before size or MIME errors, accepts declared MIME only when compatible with the normalized extension, and enables submit exactly when one selected file has no validation errors.

**Validates: Requirements 3.8, 3.9, 3.12**

### Property 7: Progress is monotonic and bounded

For all total byte counts greater than zero and all sequences of incoming progress values, normalized loaded bytes never decrease, remain between zero and total bytes inclusive, and produce a percentage between zero and 100 inclusive.

**Validates: Requirements 4.3**

### Property 8: Retry and finalization are idempotent

For all valid upload intents, interruption points, and repeated retry or finalization sequences sharing one idempotency identifier, at most one durable object and one equivalent successful receipt exist.

**Validates: Requirements 4.7**

### Property 9: Deployment mode fails closed

For all combinations of runtime environment, explicit demo flag, storage credentials, and authorizer availability, Demo_Mode occurs only in a non-production runtime with the explicit demo flag, configured production resolves to production, and incomplete production configuration resolves to disabled.

**Validates: Requirements 5.5, 7.7**

### Property 10: Demo mode performs no file I/O

For all locally valid file metadata and simulated progress schedules, Demo_Mode completes with monotonic progress without invoking network, durable storage, file streaming, or byte-reading operations.

**Validates: Requirements 5.7**

### Property 11: Filename and key safety

For all Unicode filenames, including traversal segments, separators, controls, bidi controls, reserved names, and empty names, sanitization returns a deterministic non-path-authoritative Safe_Display_Name, while the Storage_Key contains only a server namespace, generated identifier, and allowlisted extension.

**Validates: Requirements 6.1, 6.2, 6.3**

### Property 12: Content detection agrees with policy

For all supported-format byte fixtures and generated signature mutations, the detector accepts bytes only when the detected format agrees with the allowed extension and declared MIME category; mismatches never produce a successful detection.

**Validates: Requirements 6.4**

### Property 13: Public errors redact internals

For all internal errors containing credentials, tokens, stack traces, or filesystem-like paths, public error mapping returns a stable error envelope containing none of those sensitive values.

**Validates: Requirements 6.8**

### Property 14: Upload grants preserve least privilege

For all valid Upload_Intents, a decoded transfer grant binds exactly the authenticated actor scope, one Storage_Key, the policy-compatible media types, the category byte limit, and an expiration no later than the configured grant lifetime.

**Validates: Requirements 7.5**

### Property 15: Receipt completeness and time round trip

For all valid production and demo completion inputs, receipt construction includes every mode-required field, assigns the matching status and persistence value, and preserves the same completion instant through ISO 8601 serialization and parsing.

**Validates: Requirements 8.1, 8.2, 8.3**

## Error Handling

### Error Categories

- **Local validation**: count, extension, empty file, size, declared MIME, and description errors remain adjacent to the file or field and prevent submission.
- **Authorization**: unauthenticated requests return 401; authenticated actors without upload permission return 403. Neither path contacts Blob token issuance.
- **Configuration**: disabled production returns a non-retryable `STORAGE_DISABLED` capability state; no local or ephemeral upload is attempted.
- **Transfer**: abort maps to Canceled rather than Failed. Network and temporary provider failures map to retryable Failed without changing the idempotency key.
- **Inspection**: signature, parser, container, actual size, or MIME mismatch maps to non-retryable `INSPECTION_FAILED`; the private unfinalized object is deleted or isolated from successful receipts.
- **Persistence**: receipt-sidecar failure withholds success and triggers cleanup. A cleanup failure is operationally logged and returned only as a generic support-safe message.
- **Unexpected server errors**: route handlers attach a correlation/submission ID to structured logs and return a generic 500 envelope with no tokens, paths, stack, or inaccessible metadata.

The controller retains the selected file and description after retryable failure, clears stale errors when a successful terminal receipt is accepted, and announces status changes. Closing with no active transfer discards volatile UI state. Closing during transfer requires confirmation and then invokes cancellation before unmounting.

## Testing Strategy

### Tooling

Use TypeScript throughout. Add exact pinned versions of Vitest with jsdom, React Testing Library, `@testing-library/user-event`, `@testing-library/jest-dom`, `fast-check`, and `vitest-axe` (or an equivalent axe integration). Use Playwright only for responsive/focus browser tests if the repository adopts browser testing; otherwise keep those cases as component tests plus a documented manual viewport check. Add `@vercel/blob` as an exact pinned production dependency after verifying compatibility with Next.js 16.

### Property-Based Tests

Implement each correctness property as one `fast-check` test with at least 100 runs. Every test includes a comment in this exact form:

`Feature: dashboard-file-upload, Property N: <property title>`

Use generated Unicode strings, adversarial paths, extension/MIME matrices, byte boundaries, reducer event sequences, progress sequences, environment matrices, signed-intent inputs, and in-memory storage models. Keep provider and DOM operations outside generators unless mocked behind an owned interface.

### Unit and Component Tests

- Policy examples at exact lower/upper boundaries and representative signatures for all eight formats.
- Dialog trigger placement, open/close, focus entry/return, focus trap, Escape rules, drop and picker parity, error associations, privacy/mode copy, live announcements, and reset/retry controls.
- Controller behavior with fake timers and `AbortController`, including Demo_Mode zero-I/O assertions.
- Receipt locale presentation while preserving machine-readable ISO time.
- Accessibility role/name assertions and axe checks for idle, invalid, uploading, failed, and completed states.

### Route and Storage Integration Tests

- Route tests with fake authorizer, storage, inspector, and Blob grant adapter for 401, 403, bounded grant, revoked finalization, content mismatch cleanup, cancellation cleanup, idempotent finalization, and error redaction.
- Contract tests for `VercelBlobUploadStorage` with SDK calls mocked; one optional provider-backed test may verify private access and durable retrieval when test credentials are explicitly supplied.
- No test may use production credentials or make uploaded fixtures publicly readable.

### Browser and Responsive Tests

At minimum, automate the dashboard flow at desktop and 320 px viewport widths: button order, modal containment, no page-level horizontal overflow at 320 px, reachable controls in a short viewport, picker fallback without drag/drop, keyboard-only completion, cancellation confirmation, and reduced-motion compatibility.

### Validation Commands

The implementation should expose non-watch commands suitable for CI, such as `npm run test -- --run`, `npm run typecheck`, and `npm run build`. Tests requiring provider credentials remain opt-in and must skip with an explicit reason when credentials are absent.
