# Requirements Document

## Introduction

The Multimedia Dataset Upload feature enables authorized Setu360 users to add municipal datasets, images, and videos from a discoverable upload action in the dashboard header/action area. The feature stages uploaded content for review, validation, and later processing without changing published municipal indicators, scores, rankings, or media records merely because a transfer completed. Durable storage and metadata persistence must remain valid across Vercel's stateless runtime and the separately deployed Setu360 API.

## Glossary

- **Setu360_Platform**: The complete Setu360 frontend, API, and supporting durable services.
- **Dashboard**: The authenticated Setu360 dashboard whose header/action area is the primary upload entry point.
- **Upload_Workspace**: The user interface for selecting, describing, transferring, and reviewing files.
- **Upload_Service**: The Setu360 capability that validates upload requests and coordinates durable transfer and status changes.
- **Upload_Policy**: Administrator-configurable allowed formats, per-file size limits, batch count limit, and batch size limit.
- **Authorized_Uploader**: An authenticated user granted upload permission for one or more Municipalities.
- **Municipality**: An Urban Local Body represented in Setu360 and identified by a stable Setu360 municipality identifier.
- **Municipal_Context**: The Municipality, reporting period, sector, source, provenance, and descriptive metadata associated with an Upload_Item.
- **Upload_Batch**: One user-initiated collection containing between 1 and the configured maximum number of files.
- **Upload_Item**: One selected file and the metadata, progress, validation results, audit history, and durable object reference associated with that file.
- **Dataset_File**: A CSV, JSON, GeoJSON, or XLSX file intended to supply structured municipal data.
- **Image_File**: A JPEG, PNG, or WebP file intended to provide municipal evidence or descriptive media.
- **Video_File**: An MP4 or WebM file intended to provide municipal evidence or descriptive media.
- **Media_File**: An Image_File or Video_File.
- **Supported_Format**: A filename extension and detected media type pair permitted by the active Upload_Policy.
- **Configured_Size_Limit**: The active per-file byte limit for the relevant file category.
- **Staged_Dataset**: A durably stored Dataset_File that is isolated from published analytics until a separate authorized review and ingestion action occurs.
- **Staged_Media**: A durably stored Media_File awaiting security scanning or review before publication or attachment.
- **Upload_Record**: Durable metadata describing an Upload_Item independently of a web request or runtime instance.
- **Content_Hash**: A deterministic cryptographic digest calculated from the complete file bytes.
- **Duplicate**: A file whose Content_Hash matches an existing accessible Upload_Record within the same Municipality and upload category.
- **Terminal_Status**: A status of Succeeded, Failed, Canceled, Rejected, or Duplicate.
- **Transient_Failure**: A retryable interruption such as a network timeout, temporary service unavailability, or expired transfer authorization.
- **Validation_Error**: A field-specific or file-specific explanation that identifies a rejected value and a corrective action.
- **Durable_Object_Storage**: Persistent file storage whose lifetime is independent of Vercel or API process filesystems and request lifetimes.
- **Durable_Metadata_Store**: Persistent storage for Upload_Records whose lifetime is independent of runtime instances.
- **Quarantine**: A state in which uploaded bytes are inaccessible to public views and downstream analytics pending validation and security checks.
- **Processing_Route**: The category-specific staged workflow selected for a Dataset_File, Image_File, or Video_File.
- **Published_Analytics**: Municipal indicators, scores, rankings, forecasts, anomalies, and reports visible in Setu360.
- **Assistive_Technology**: Software or hardware used to interact with interfaces through accessibility APIs.

## Requirements

### Requirement 1: Discoverable Upload Entry

**User Story:** As an Authorized_Uploader, I want a visible upload action on the Dashboard, so that I can start an upload without searching through unrelated pages.

#### Acceptance Criteria

1. WHILE an Authorized_Uploader is viewing the Dashboard, THE Dashboard SHALL present a labeled upload action in the header/action area.
2. WHEN an Authorized_Uploader activates the upload action, THE Setu360_Platform SHALL open the Upload_Workspace.
3. WHILE the Upload_Workspace is open, THE Upload_Workspace SHALL identify datasets, photos, and videos as available upload categories.
4. IF a user lacks upload permission for every Municipality, THEN THE Dashboard SHALL replace the upload action with an upload-unavailable state that identifies the required permission.

### Requirement 2: File Selection and Drag-and-Drop

**User Story:** As an Authorized_Uploader, I want to select or drag files, so that I can use the input method best suited to my workflow.

#### Acceptance Criteria

1. WHEN an Authorized_Uploader activates file selection, THE Upload_Workspace SHALL allow selection of one or more Dataset_Files, Image_Files, and Video_Files up to the active batch count limit.
2. WHEN an Authorized_Uploader drops files on the designated drop target, THE Upload_Workspace SHALL add the files to the same pending Upload_Batch used by file selection.
3. WHEN files are added through either input method, THE Upload_Workspace SHALL display one pending Upload_Item for each selected file.
4. IF adding files would exceed the active batch count limit, THEN THE Upload_Workspace SHALL retain the files within the limit and identify every excluded file.
5. WHEN an Authorized_Uploader removes a pending Upload_Item before transfer, THE Upload_Workspace SHALL remove only the selected Upload_Item from the Upload_Batch.

### Requirement 3: Supported Formats and Configurable Limits

**User Story:** As a platform administrator, I want explicit formats and configurable limits, so that upload capacity can be controlled without presenting ambiguous rules to uploaders.

#### Acceptance Criteria

1. THE Upload_Policy SHALL support CSV, JSON, GeoJSON, and XLSX Dataset_Files by default.
2. THE Upload_Policy SHALL support JPEG, PNG, and WebP Image_Files by default.
3. THE Upload_Policy SHALL support MP4 and WebM Video_Files by default.
4. THE Upload_Policy SHALL define default per-file limits of 50 MiB for Dataset_Files, 20 MiB for Image_Files, and 500 MiB for Video_Files.
5. THE Upload_Policy SHALL define default limits of 10 files and 1 GiB per Upload_Batch.
6. WHEN an administrator changes an Upload_Policy value, THE Upload_Service SHALL apply the new value to Upload_Batches created after the change.
7. WHILE an Authorized_Uploader is preparing an Upload_Batch, THE Upload_Workspace SHALL display the active Supported_Formats and Configured_Size_Limits.
8. IF a file extension and detected media type do not form a Supported_Format pair, THEN THE Upload_Service SHALL reject the file with a format Validation_Error.
9. IF a file byte count exceeds the relevant Configured_Size_Limit, THEN THE Upload_Service SHALL reject the file with the detected byte count and active limit.
10. IF an Upload_Batch byte count exceeds the active batch size limit, THEN THE Upload_Service SHALL prevent transfer and identify the excess byte count.

### Requirement 4: Metadata and Municipal Context

**User Story:** As an Authorized_Uploader, I want to describe each upload in municipal context, so that reviewers can identify the source, scope, and intended use.

#### Acceptance Criteria

1. WHEN an Upload_Item is prepared, THE Upload_Workspace SHALL require selection of a Municipality within the Authorized_Uploader's permitted Municipality scope.
2. WHEN a Dataset_File is prepared, THE Upload_Workspace SHALL require a reporting period, sector, source name, and provenance classification.
3. WHEN a Media_File is prepared, THE Upload_Workspace SHALL require a title, evidence category, and capture date.
4. WHERE an Image_File conveys information, THE Upload_Workspace SHALL provide an alternative-text field.
5. WHERE location metadata is supplied, THE Upload_Service SHALL associate latitude and longitude with the Upload_Record.
6. WHERE one Municipal_Context value applies to multiple Upload_Items, THE Upload_Workspace SHALL allow the Authorized_Uploader to apply the value to selected Upload_Items.
7. WHEN metadata is persisted, THE Upload_Service SHALL preserve the entered Unicode text and structured values without semantic alteration.
8. IF required Municipal_Context is missing or outside the Authorized_Uploader's scope, THEN THE Upload_Service SHALL prevent transfer and identify each invalid field.

### Requirement 5: Validation and Clear Errors

**User Story:** As an Authorized_Uploader, I want validation before and after transfer, so that I can correct problems without guessing.

#### Acceptance Criteria

1. WHEN files and metadata are added to an Upload_Batch, THE Upload_Workspace SHALL validate all locally verifiable format, size, count, and required-field rules before enabling transfer.
2. WHEN the Upload_Service receives an upload request, THE Upload_Service SHALL validate authorization, Upload_Policy, Municipal_Context, declared media type, detected media type, and file size.
3. IF validation fails for one Upload_Item, THEN THE Upload_Service SHALL reject only the invalid Upload_Item and preserve other valid Upload_Items for transfer.
4. IF validation fails, THEN THE Upload_Workspace SHALL display a Validation_Error adjacent to the affected file or field.
5. IF a file contains zero bytes, THEN THE Upload_Service SHALL reject the file as empty.
6. IF file bytes cannot be parsed or decoded according to the selected category, THEN THE Upload_Service SHALL move the Upload_Item to Rejected status with a category-specific explanation.
7. WHEN a user corrects a validation failure, THE Upload_Workspace SHALL revalidate the corrected Upload_Item without requiring reselection of unaffected files.

### Requirement 6: Progress, Cancellation, and Retry

**User Story:** As an Authorized_Uploader, I want progress and recovery controls, so that large media transfers remain manageable on unreliable connections.

#### Acceptance Criteria

1. WHILE an Upload_Item is transferring, THE Upload_Workspace SHALL display transferred bytes, total bytes, percentage complete, and current status for that Upload_Item.
2. WHILE an Upload_Batch is transferring, THE Upload_Workspace SHALL display aggregate transferred bytes, aggregate total bytes, and completed item count.
3. WHEN additional bytes are durably accepted for an Upload_Item, THE Upload_Service SHALL report progress that is greater than or equal to the previously reported byte count and less than or equal to total bytes.
4. WHEN an Authorized_Uploader cancels an active Upload_Item, THE Upload_Service SHALL stop accepting new bytes for the canceled transfer and assign Canceled status.
5. WHEN an Authorized_Uploader cancels an active Upload_Batch, THE Upload_Service SHALL request cancellation for every non-terminal Upload_Item in the Upload_Batch.
6. IF a Transient_Failure interrupts an Upload_Item, THEN THE Upload_Workspace SHALL offer a retry action that identifies the interrupted Upload_Item.
7. WHEN an Authorized_Uploader retries an interrupted Upload_Item, THE Upload_Service SHALL resume from verified durable progress or restart the file without creating more than one successful Upload_Record.
8. IF a retry is ineligible because of authorization, policy, or file-integrity changes, THEN THE Upload_Service SHALL return a Validation_Error that identifies the changed condition.

### Requirement 7: Durable Storage and Persistence

**User Story:** As an Authorized_Uploader, I want completed uploads to persist, so that runtime restarts and deployments do not lose municipal evidence or upload history.

#### Acceptance Criteria

1. WHEN file transfer completes, THE Upload_Service SHALL persist the complete file in Durable_Object_Storage before assigning Succeeded status.
2. WHEN an Upload_Item changes status, THE Upload_Service SHALL persist the status and associated metadata in the Durable_Metadata_Store.
3. THE Setu360_Platform SHALL retain authoritative upload bytes and Upload_Records independently of Vercel function-local filesystems, API process-local filesystems, and individual request lifetimes.
4. WHEN a runtime instance restarts after an upload succeeds, THE Upload_Service SHALL retrieve the same Upload_Record and durable object reference.
5. IF durable object persistence or metadata persistence fails, THEN THE Upload_Service SHALL withhold Succeeded status and report a retryable or terminal storage error.
6. WHEN temporary transfer data is no longer referenced by an active or retryable upload, THE Upload_Service SHALL schedule the temporary transfer data for deletion within 24 hours.
7. WHEN an authorized user requests upload history, THE Upload_Service SHALL return persisted Upload_Records scoped to the user's permitted Municipalities.

### Requirement 8: Safe Dataset Staging and Processing

**User Story:** As a municipal data reviewer, I want datasets staged before ingestion, so that an upload cannot silently alter published analytics.

#### Acceptance Criteria

1. WHEN a Dataset_File transfer succeeds, THE Upload_Service SHALL assign the Dataset_File to the dataset Processing_Route as a Staged_Dataset.
2. WHEN a Staged_Dataset enters processing, THE Setu360_Platform SHALL inspect the file structure and produce a non-destructive summary of sheets or records, columns or fields, row count, and parsing errors applicable to the format.
3. WHILE a Staged_Dataset lacks a separate authorized ingestion approval, THE Setu360_Platform SHALL keep Published_Analytics unchanged by the Staged_Dataset.
4. WHEN a Staged_Dataset is parsed for preview, THE Setu360_Platform SHALL preserve the original uploaded bytes as the immutable source artifact.
5. IF a Dataset_File contains an unsupported schema or malformed record, THEN THE Setu360_Platform SHALL retain the Staged_Dataset in Quarantine and report the affected sheet, row, column, or field when available.
6. WHEN dataset inspection completes, THE Setu360_Platform SHALL record inspection status separately from transfer status.
7. THE Setu360_Platform SHALL require a separately specified authorized review and ingestion action before a Staged_Dataset can modify Published_Analytics.

### Requirement 9: Safe Image and Video Processing

**User Story:** As a municipal reviewer, I want media processed as evidence, so that photos and videos do not become structured performance data by implication.

#### Acceptance Criteria

1. WHEN an Image_File transfer succeeds, THE Upload_Service SHALL assign the Image_File to the image Processing_Route as Staged_Media.
2. WHEN a Video_File transfer succeeds, THE Upload_Service SHALL assign the Video_File to the video Processing_Route as Staged_Media.
3. WHILE Staged_Media awaits security scanning or review, THE Setu360_Platform SHALL keep Staged_Media in Quarantine.
4. WHEN an Image_File is decoded, THE Setu360_Platform SHALL record detected dimensions and media type in the Upload_Record.
5. WHEN a Video_File is inspected, THE Setu360_Platform SHALL record detected duration, dimensions, and media type in the Upload_Record.
6. WHILE Staged_Media lacks a separate publication or attachment approval, THE Setu360_Platform SHALL keep public media views and Published_Analytics unchanged by the Staged_Media.
7. IF media inspection detects corrupt or unsafe content, THEN THE Setu360_Platform SHALL assign Rejected status and prevent public or analytics access to the media.
8. THE Setu360_Platform SHALL treat Media_Files as evidence attachments rather than indicator values unless a separately specified authorized extraction and ingestion workflow approves derived data.

### Requirement 10: Duplicate and Idempotent Handling

**User Story:** As an Authorized_Uploader, I want duplicate detection, so that repeated transfers do not create ambiguous municipal records.

#### Acceptance Criteria

1. WHEN complete file bytes are durably received, THE Upload_Service SHALL calculate and persist a Content_Hash for the Upload_Item.
2. WHEN a Content_Hash matches an accessible Upload_Record in the same Municipality and upload category, THE Upload_Service SHALL identify the Upload_Item as a Duplicate before publication or ingestion.
3. WHEN a Duplicate is identified, THE Upload_Workspace SHALL show the existing filename, upload date, uploader identity, and status permitted by the requesting user's access scope.
4. WHEN an Authorized_Uploader confirms reuse of a Duplicate, THE Upload_Service SHALL associate the new Municipal_Context with the existing durable object without overwriting the existing Upload_Record.
5. WHERE policy permits retention of a Duplicate as a separate Upload_Record, THE Upload_Workspace SHALL require a duplicate-retention reason.
6. WHEN the same transfer completion request is received more than once, THE Upload_Service SHALL return the original completion result without creating an additional successful Upload_Record.
7. IF a matching Content_Hash belongs to a Municipality outside the requesting user's scope, THEN THE Upload_Service SHALL report the duplicate decision without exposing the inaccessible Municipality or uploader metadata.

### Requirement 11: Success State and Upload History

**User Story:** As an Authorized_Uploader, I want an unambiguous completion state, so that I know what was stored and what happens next.

#### Acceptance Criteria

1. WHEN an Upload_Item reaches Succeeded status, THE Upload_Workspace SHALL display the filename, category, Municipality, byte count, completed time, and Processing_Route status.
2. WHEN every Upload_Item reaches a Terminal_Status, THE Upload_Workspace SHALL display batch totals for succeeded, failed, canceled, rejected, and duplicate items.
3. WHEN an Upload_Item succeeds, THE Upload_Workspace SHALL distinguish successful storage from dataset ingestion, media publication, and analytics updates.
4. WHEN an Authorized_Uploader opens an Upload_Record, THE Upload_Workspace SHALL display the Upload_Record's status history and permitted next actions.
5. IF an Upload_Batch contains mixed outcomes, THEN THE Upload_Workspace SHALL preserve successful Upload_Items and offer retry actions only for eligible unsuccessful Upload_Items.

### Requirement 12: Authorization, Security, and Auditability

**User Story:** As a Setu360 administrator, I want uploads authorized, isolated, and auditable, so that municipal data and media remain protected.

#### Acceptance Criteria

1. WHEN a user requests an upload operation, THE Upload_Service SHALL authenticate the user and authorize the operation against the requested Municipality and action.
2. IF authentication fails, THEN THE Upload_Service SHALL reject the operation without accepting file bytes.
3. IF Municipality authorization fails, THEN THE Upload_Service SHALL reject the operation without creating an Upload_Record in the requested Municipality.
4. WHILE an Upload_Item is in Quarantine, THE Setu360_Platform SHALL restrict content access to authorized uploaders, reviewers, and administrators within the permitted Municipality scope.
5. THE Setu360_Platform SHALL protect uploaded bytes and Upload_Records with encryption in transit and encryption at rest.
6. WHEN an Upload_Item is accepted, canceled, retried, rejected, reused, approved, published, or submitted for ingestion, THE Upload_Service SHALL append an audit event containing actor identifier, timestamp, Municipality, action, outcome, and Upload_Record identifier.
7. THE Upload_Service SHALL validate authorization at the time of every retry, read, review, reuse, publication, and ingestion-related request.
8. IF active-content or malware scanning reports unsafe content, THEN THE Setu360_Platform SHALL retain the Upload_Item in Quarantine or assign Rejected status according to security policy.
9. IF a filename contains path components or control characters, THEN THE Upload_Service SHALL store a safe display name and prevent the filename from controlling a storage path.
10. WHEN an error is shown to a user, THE Upload_Service SHALL omit credentials, storage secrets, internal filesystem paths, and metadata outside the user's access scope.

### Requirement 13: Accessibility and Responsive Interaction

**User Story:** As an Authorized_Uploader using a keyboard or Assistive_Technology, I want an accessible upload workflow, so that I can complete every upload task without drag-and-drop or pointer input.

#### Acceptance Criteria

1. THE Upload_Workspace SHALL provide keyboard-operable controls for file selection, metadata entry, validation review, transfer, cancellation, retry, and result review.
2. THE Upload_Workspace SHALL provide a visible focus indicator for every interactive upload control.
3. THE Upload_Workspace SHALL expose programmatic labels, instructions, required states, error associations, progress values, and status changes to Assistive_Technology.
4. WHEN an Upload_Item status changes, THE Upload_Workspace SHALL announce the filename and new status through a non-interrupting status region.
5. IF validation prevents transfer, THEN THE Upload_Workspace SHALL move focus to an error summary that links to each affected field or Upload_Item.
6. WHILE the viewport width is 320 CSS pixels or greater, THE Upload_Workspace SHALL present upload controls without requiring horizontal scrolling for primary form content.
7. THE Upload_Workspace SHALL meet WCAG 2.2 Level AA success criteria applicable to the upload workflow.

## Formal Correctness Properties

The following properties identify high-value behavior suitable for property-based testing of Setu360-owned validation, state-transition, and routing logic. External storage, malware scanning, browser accessibility APIs, and authorization-provider wiring additionally require representative integration tests.

1. **Classification determinism:** For every generated filename, declared media type, and detected media type tuple, repeated classification under one Upload_Policy returns the same category or the same format rejection.
2. **Selection equivalence:** For every valid ordered file list within policy limits, adding the list through file selection and adding the same list through drag-and-drop produce equivalent pending Upload_Items and validation results.
3. **Size-boundary property:** For every category with limit `L`, a generated file of size `n` passes size validation exactly when `0 < n <= L`; a file of size `0` receives the empty-file error and a file of size `n > L` receives the size-limit error.
4. **Batch accounting invariant:** For every Upload_Batch, aggregate total bytes equal the sum of Upload_Item total bytes, and terminal category counts sum to the number of Terminal_Status items.
5. **Metadata round trip:** For every valid generated Municipal_Context containing Unicode text and structured values, persisting and retrieving the context produces an equivalent context.
6. **Progress monotonicity:** For every generated valid sequence of accepted transfer parts, reported durable bytes remain in `[0, totalBytes]`, never decrease, and equal `totalBytes` before Succeeded status.
7. **Cancellation safety:** For every non-terminal upload state, applying cancellation one or more times converges to Canceled status and cannot subsequently produce Succeeded status without a new retry or transfer identity.
8. **Retry idempotence:** For every generated interruption point and number of repeated completion requests, a successful retry produces one successful Upload_Record and one durable file whose Content_Hash equals the original bytes.
9. **Duplicate equivalence:** For every byte sequence `b`, identical copies of `b` produce the same Content_Hash; reuse preserves the existing object and Upload_Record while associating the requested new Municipal_Context.
10. **Staging isolation invariant:** For every generated valid Dataset_File or Media_File and every sequence ending before explicit approval, Published_Analytics remain equivalent to Published_Analytics before upload.
11. **Routing partition:** For every Supported_Format, exactly one Processing_Route is selected: dataset for CSV, JSON, GeoJSON, and XLSX; image for JPEG, PNG, and WebP; video for MP4 and WebM.
12. **Authorization non-interference:** For every generated user and Municipality pair outside the user's scope, upload and record-access operations create no Municipality Upload_Record and disclose no protected Municipal_Context.
13. **Filename sanitization invariant:** For every generated filename containing separators, traversal segments, or control characters, the resulting display name contains no storage-path authority and the durable object key is independent of the untrusted path components.
14. **Status-transition validity:** For every generated operation sequence, each Upload_Item status transition belongs to the defined upload state machine, every Terminal_Status rejects ordinary progress updates, and repeated idempotent operations preserve the same terminal outcome.

## Scope Boundaries and Assumptions

- Upload completion means durable storage and staging; upload completion does not mean dataset ingestion, media publication, or recalculation of Published_Analytics.
- The requirements establish permission-based behavior without selecting an identity provider or fixed role taxonomy because the current Setu360 code does not yet expose production authentication.
- Durable_Object_Storage and the Durable_Metadata_Store may be supplied by compatible managed services, but runtime-local filesystems are not authoritative storage.
- Dataset schema mapping, approval policy, indicator conflict resolution, score recalculation, media publication policy, retention duration for successful records, and destructive replacement behavior require separate specifications before implementation.
