# Implementation Plan: Dashboard File Upload

## Overview

Implement the feature in the existing Next.js/TypeScript frontend. The plan progresses from pure domain logic to transfer/storage adapters, server routes, accessible UI, dashboard wiring, and final validation. Dependency notes form a directed acyclic graph: a task may start when every listed dependency is complete, and tasks with the same completed dependencies may run in parallel.

## Task Dependency Graph

```json
{
  "waves": [
    { "wave": 1, "tasks": ["1"] },
    { "wave": 2, "tasks": ["2", "3"] },
    { "wave": 3, "tasks": ["4"] },
    { "wave": 4, "tasks": ["5", "6"] },
    { "wave": 5, "tasks": ["7"] },
    { "wave": 6, "tasks": ["8"] }
  ]
}
```

Optional test subtasks depend on their adjacent implementation subtask and do not block independent implementation branches until a checkpoint explicitly requires those tests.

## Tasks

- [x] 1. Establish upload types, policy, and test tooling
  - [x] 1.1 Configure exact-pinned upload and test dependencies
    - Add an exact version of `@vercel/blob` compatible with Next.js 16.
    - Add exact versions of Vitest/jsdom, React Testing Library, user-event, jest-dom, fast-check, and axe integration.
    - Add non-watch `test`, `test:run`, and `typecheck` scripts and test setup without changing existing build behavior.
    - _Requirements: 3.1, 3.2, 3.3, 9.6_

  - [x] 1.2 Create shared upload types and immutable policy
    - Define categories, modes, statuses, errors, progress, intent, receipt, and policy interfaces under `frontend/lib/upload/`.
    - Encode the single-file rule, extension/MIME matrices, description limit, and category byte limits.
    - _Depends on: 1.1_
    - _Requirements: 2.1, 2.5, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

  - [x] 1.3 Implement classification and validation functions
    - Implement deterministic extension normalization, one-file selection, category classification, Unicode description length, zero-byte and size checks, declared MIME compatibility, stable error priority, and submit gating.
    - Return structured errors suitable for field association and server reuse.
    - _Depends on: 1.2_
    - _Requirements: 2.1, 2.3, 2.5, 3.7, 3.8, 3.9, 3.10, 3.11, 3.12_

  - [ ]* 1.4 Write property test for selection cardinality
    - **Property 1: Selection cardinality**
    - Generate arbitrary file lists and verify the one-file invariant.
    - **Validates: Requirements 2.1, 2.3**
    - _Depends on: 1.3_

  - [ ]* 1.5 Write property test for Unicode description boundary
    - **Property 2: Unicode description boundary**
    - Generate Unicode descriptions and verify the 500-code-point boundary.
    - **Validates: Requirements 2.5**
    - _Depends on: 1.3_

  - [ ]* 1.6 Write property test for policy classification
    - **Property 4: Policy classification is a total disjoint partition**
    - Generate allowed extension/MIME pairs and case variants.
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.7**
    - _Depends on: 1.3_

  - [ ]* 1.7 Write property test for category size boundaries
    - **Property 5: Category size boundaries**
    - Generate category/size pairs around zero and each exact limit.
    - **Validates: Requirements 3.4, 3.5, 3.6, 3.10, 3.11**
    - _Depends on: 1.3_

  - [ ]* 1.8 Write property test for validation and submit gating
    - **Property 6: Validation model and submit gating**
    - Generate valid and conflicting metadata and compare results with the policy model.
    - **Validates: Requirements 3.8, 3.9, 3.12**
    - _Depends on: 1.3_

  - [ ]* 1.9 Write focused unit tests for validation examples
    - Cover every supported format, exact limits, zero bytes, unsupported extensions, MIME conflicts, and stable public messages.
    - _Depends on: 1.3_
    - _Requirements: 3.1, 3.2, 3.3, 3.8, 3.9, 3.10, 3.11_

- [ ] 2. Implement upload state and client adapters
  - [-] 2.1 Implement the upload reducer and controller contract
    - Encode permitted states/events, canonical reset, terminal states, active-transfer guards, retry identity retention, and stale-error clearing on success.
    - _Depends on: 1.2, 1.3_
    - _Requirements: 2.6, 4.4, 4.6, 4.7, 4.8, 4.9, 8.6, 8.7_

  - [ ]* 2.2 Write property test for upload state invariants
    - **Property 3: Upload state invariants**
    - Generate reachable event sequences and verify reset and active-transfer guards.
    - **Validates: Requirements 2.6, 4.8**
    - _Depends on: 2.1_

  - [~] 2.3 Implement progress normalization and cancellation plumbing
    - Clamp progress, preserve monotonic loaded bytes, derive percentage, and connect `AbortController` cancellation to controller states.
    - _Depends on: 2.1_
    - _Requirements: 4.2, 4.3, 4.4_

  - [ ]* 2.4 Write property test for monotonic bounded progress
    - **Property 7: Progress is monotonic and bounded**
    - Generate arbitrary incoming progress sequences and totals.
    - **Validates: Requirements 4.3**
    - _Depends on: 2.3_

  - [-] 2.5 Implement deployment-mode resolution and capability loading
    - Resolve `production`, `demo`, or `disabled` from server-only environment inputs and expose non-secret configuration to the client.
    - Enforce explicit non-production demo activation and fail-closed production defaults.
    - _Depends on: 1.2_
    - _Requirements: 5.5, 5.6, 5.9, 7.7, 7.8, 8.5_

  - [ ]* 2.6 Write property test for fail-closed deployment mode
    - **Property 9: Deployment mode fails closed**
    - Generate runtime, credentials, authorizer, and demo-flag combinations.
    - **Validates: Requirements 5.5, 7.7**
    - _Depends on: 2.5_

  - [~] 2.7 Implement the no-I/O demo upload client
    - Use fake-timer-friendly cancellable progress and metadata-only demo receipts.
    - Prevent byte reads, network calls, durable storage calls, and production success status.
    - _Depends on: 2.1, 2.3, 2.5_
    - _Requirements: 5.6, 5.7, 5.8, 8.2_

  - [ ]* 2.8 Write property test for demo zero-I/O behavior
    - **Property 10: Demo mode performs no file I/O**
    - Generate valid metadata and progress schedules while spying on all I/O boundaries.
    - **Validates: Requirements 5.7**
    - _Depends on: 2.7_

  - [~] 2.9 Implement the production upload client
    - Wrap Vercel Blob client upload, intent acquisition, progress callback, finalization, cancellation cleanup, retry, and typed error mapping behind `UploadClient`.
    - Preserve one idempotency key across retries and never expose storage credentials.
    - _Depends on: 2.1, 2.3, 2.5; implements the client side of the API contracts completed in Task 4_
    - _Requirements: 4.1, 4.2, 4.4, 4.5, 4.6, 4.7, 5.1, 5.2_
- [ ] 3. Implement server security, inspection, and storage foundations
  - [~] 3.1 Create the fail-closed administrator authorization boundary
    - Define `UploadAuthorizer`, actor, and permission contracts with a default production adapter that denies access until a real authentication method is configured.
    - Ensure actor identity comes from trusted server context rather than client headers.
    - _Depends on: 1.2, 2.5_
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.6, 7.8_

  - [-] 3.2 Implement secure filename and storage-key generation
    - Normalize Unicode, strip path/control/bidi content, handle reserved or empty names, bound display length, and generate UUID-based private keys with allowlisted extensions.
    - _Depends on: 1.2_
    - _Requirements: 6.1, 6.2, 6.3_

  - [ ]* 3.3 Write property test for filename and key safety
    - **Property 11: Filename and key safety**
    - Generate arbitrary Unicode and adversarial path-like filenames.
    - **Validates: Requirements 6.1, 6.2, 6.3**
    - _Depends on: 3.2_

  - [-] 3.4 Implement content signature and structure inspectors
    - Add inert format checks for JPEG, PNG, WebP, MP4, WebM, XLSX, JSON, and CSV.
    - Reject signature/category mismatches and active XLSX package entries without executing uploaded content.
    - _Depends on: 1.2, 1.3_
    - _Requirements: 3.9, 6.4, 6.5, 6.6_

  - [ ]* 3.5 Write property test for policy-aligned content detection
    - **Property 12: Content detection agrees with policy**
    - Generate supported signatures, controlled mutations, and mismatch combinations.
    - **Validates: Requirements 6.4**
    - _Depends on: 3.4_

  - [x] 3.6 Implement safe server error mapping and structured logs
    - Map internal failures to stable envelopes and redact credentials, tokens, stacks, paths, and inaccessible object metadata.
    - Log only correlation/submission identifiers and operationally necessary fields.
    - _Depends on: 1.2_
    - _Requirements: 6.8, 8.6_

  - [ ]* 3.7 Write property test for public error redaction
    - **Property 13: Public errors redact internals**
    - Generate errors containing secret- and path-like values and verify public output.
    - **Validates: Requirements 6.8**
    - _Depends on: 3.6_

  - [~] 3.8 Implement signed, least-privilege upload intents
    - Bind actor scope, submission ID, one generated key, compatible MIME types, exact maximum bytes, description metadata, and short expiration.
    - Verify signature, expiry, actor, and key on every mutation.
    - _Depends on: 3.1, 3.2_
    - _Requirements: 7.1, 7.2, 7.5, 7.6_

  - [ ]* 3.9 Write property test for bounded upload grants
    - **Property 14: Upload grants preserve least privilege**
    - Generate valid intents, encode/decode grants, and assert exact bounded fields and lifetime.
    - **Validates: Requirements 7.5**
    - _Depends on: 3.8_

  - [~] 3.10 Implement the private storage abstraction and Vercel Blob adapter
    - Implement stat, bounded reads, receipt read/write, scoped delete, and client-upload token behavior without runtime-local filesystem use.
    - Keep objects private and provide an in-memory fake only for automated tests.
    - _Depends on: 1.1, 1.2, 3.2, 3.8_
    - _Requirements: 4.5, 5.1, 5.3, 5.4, 6.7_

  - [~] 3.11 Implement receipt construction and idempotent persistence
    - Build production/demo receipts, persist production receipt sidecars, return an existing equivalent receipt on repeated finalization, and reject conflicting reuse.
    - Preserve ISO 8601 UTC completion time and authenticated actor identity for production receipts.
    - _Depends on: 1.2, 3.10_
    - _Requirements: 4.7, 5.2, 5.3, 5.4, 6.9, 8.1, 8.2, 8.3_

  - [ ]* 3.12 Write property test for retry and finalization idempotence
    - **Property 8: Retry and finalization are idempotent**
    - Generate interruption/retry/finalization sequences against the in-memory storage model.
    - **Validates: Requirements 4.7**
    - _Depends on: 3.11_

  - [ ]* 3.13 Write property test for receipt completeness and time round trip
    - **Property 15: Receipt completeness and time round trip**
    - Generate production and demo completion inputs and verify required fields, status, persistence, and timestamp round trip.
    - **Validates: Requirements 8.1, 8.2, 8.3**
    - _Depends on: 3.11_

  - [ ]* 3.14 Write inspector and storage unit tests
    - Cover representative valid and corrupt fixtures, inert script/formula/macro-like content, private grants, bounded reads, receipt failure cleanup, and cleanup failure handling.
    - _Depends on: 3.4, 3.10, 3.11_
    - _Requirements: 5.2, 5.3, 6.4, 6.5, 6.6, 6.7_

- [ ] 4. Implement authenticated upload Route Handlers
  - [~] 4.1 Implement the upload configuration endpoint
    - Return mode, policy, authentication availability, and privacy messaging with `Cache-Control: no-store` and no secrets.
    - _Depends on: 2.5, 3.1_
    - _Requirements: 3.1, 3.2, 3.3, 5.5, 5.6, 5.9, 7.7, 7.8_

  - [~] 4.2 Implement intent creation and Blob client-upload callback routes
    - Revalidate count, extension, size, declared MIME, and description on the server.
    - Authenticate and authorize before issuing a grant restricted to the signed server-generated key and policy limits.
    - _Depends on: 1.3, 3.1, 3.6, 3.8, 3.10_
    - _Requirements: 3.7, 3.8, 3.9, 3.10, 3.11, 7.1, 7.2, 7.3, 7.4, 7.5_

  - [~] 4.3 Implement finalization and cancellation routes
    - Reauthorize, verify signed intent and stored metadata, inspect bytes, persist one receipt, and delete invalid or canceled unfinalized objects.
    - Withhold success on inspection or receipt failure and return typed retryability.
    - _Depends on: 3.1, 3.4, 3.6, 3.8, 3.10, 3.11_
    - _Requirements: 4.4, 4.5, 4.7, 5.2, 5.3, 5.4, 6.4, 6.5, 6.9, 7.6_

  - [ ]* 4.4 Write Route Handler integration tests
    - Test 401/403 without grant issuance, policy rejection, bounded grant, expired intent, revoked finalization, content mismatch cleanup, cancellation cleanup, repeated finalization, private receipt, and redacted 5xx errors.
    - _Depends on: 4.1, 4.2, 4.3_
    - _Requirements: 4.1, 4.5, 4.7, 5.1, 5.2, 5.3, 6.5, 6.7, 6.8, 7.1, 7.2, 7.3, 7.4, 7.6_

- [~] 5. Checkpoint - validate domain and server layers
  - Run the non-watch unit/property suite, TypeScript checking, and targeted route integration tests.
  - Ensure all tests pass, ask the user if questions arise.
  - _Depends on: 1.3, 2.7, 3.11, 4.3_
- [ ] 6. Build the accessible responsive upload dialog
  - [~] 6.1 Implement the semantic modal shell and focus lifecycle
    - Add labeled dialog semantics, focus entry/trap/return, body scroll lock, overlay/close behavior, and Escape cancellation confirmation during active transfer.
    - Add responsive centered/sheet layouts with internal vertical overflow and visible focus styles.
    - _Depends on: 1.1, 2.1, 2.5_
    - _Requirements: 1.2, 1.4, 1.5, 9.1, 9.2, 9.3, 9.4, 9.5, 9.7, 9.8_

  - [~] 6.2 Implement dropzone, file picker, metadata, and validation UI
    - Render category/format/limit guidance, one-file picker and drop handling, filename/size/category summary, optional 500-character description, associated errors, submit gating, and reset.
    - Preserve picker operation when drag/drop is unavailable.
    - _Depends on: 1.3, 6.1_
    - _Requirements: 1.3, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.12, 9.6, 9.9_

  - [~] 6.3 Implement progress, status, control, and receipt views
    - Wire production/demo clients through the controller and render status, progressbar, cancel, retry, reset, success receipt, localized time, and durable/non-persistent mode.
    - Add authorized-content privacy guidance and polite live announcements.
    - _Depends on: 2.7, 2.9, 3.11, 6.2; Task 2.9 also requires Task 4_
    - _Requirements: 4.2, 4.4, 4.6, 4.8, 4.9, 5.6, 5.8, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 9.6_

  - [ ]* 6.4 Write dialog component and accessibility tests
    - Test picker/drop behavior, full metadata display, focus entry/trap/return, Escape rules, errors, progress semantics, cancel/retry/reset, mode/privacy copy, receipts, live regions, and axe results for major states.
    - _Depends on: 6.1, 6.2, 6.3_
    - _Requirements: 1.2, 1.3, 1.4, 1.5, 2.2, 2.4, 4.2, 4.4, 4.6, 4.9, 8.1, 8.2, 8.4, 8.5, 8.6, 8.7, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.9_

- [ ] 7. Integrate the dialog into the live dashboard
  - [~] 7.1 Add the Upload button beside Compare
    - Use the existing Lucide `Upload` import and Setu360 button styles.
    - Preserve the Cycle, sector, and Compare controls and provide disabled/auth explanation from capability configuration.
    - _Depends on: 4.1, 6.3_
    - _Requirements: 1.1, 1.2, 7.8_

  - [~] 7.2 Wire modal lifecycle without disturbing dashboard data flows
    - Connect trigger refs, dialog open state, lazy client behavior, and independent capability errors without changing overview, leaderboard, sector filtering, or Compare navigation.
    - _Depends on: 7.1_
    - _Requirements: 1.2, 1.5, 4.9_

  - [ ]* 7.3 Write dashboard integration tests
    - Verify Upload appears immediately after Compare, opens without navigation, restores focus, respects disabled mode, and leaves existing controls functional.
    - _Depends on: 7.2_
    - _Requirements: 1.1, 1.2, 1.5, 7.8_

  - [ ]* 7.4 Write responsive browser tests
    - At desktop and 320 px widths, verify trigger visibility, modal containment, no page-level horizontal overflow, short-height internal scrolling, reachable actions, keyboard-only flow, picker fallback, and reduced-motion behavior.
    - _Depends on: 7.2_
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.7, 9.8, 9.9_

- [~] 8. Final checkpoint - validate the integrated feature
  - Run the single-execution test suite, property tests with at least 100 runs each, typecheck, and production build.
  - Verify no test uses production credentials, no object is configured public, and provider-backed tests skip explicitly when credentials are absent.
  - Ensure all tests pass, ask the user if questions arise.
  - _Depends on: 4.4, 6.4, 7.3, 7.4_

## Notes

- Tasks marked with `*` are optional test tasks and can be skipped for a faster prototype; core implementation tasks are not optional.
- Every property test must contain the tag comment `Feature: dashboard-file-upload, Property N: <property title>` and run at least 100 generated cases.
- Production upload remains disabled until both private durable storage and a trusted administrator authentication method are configured.
- Demo mode is explicitly non-production, never transmits file bytes, and must never display durable success wording.
