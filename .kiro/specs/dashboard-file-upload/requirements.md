# Requirements Document

## Introduction

The Dashboard File Upload feature adds a visible Upload action beside Compare on the Setu360 `/dashboard` page. An authenticated administrator can submit one dataset, photo, or video with an optional description, monitor transfer status, and receive a clear storage receipt. Production uploads use durable object storage rather than Vercel function-local filesystems. A credential-free prototype mode validates files locally but does not transmit or persist file bytes.

## Glossary

- **Setu360_Platform**: The Setu360 web application and server-side upload routes.
- **Dashboard**: The Setu360 page served at `/dashboard`.
- **Upload_Button**: The labeled action positioned beside the Dashboard Compare control.
- **Upload_Dialog**: The modal interface for selecting, validating, describing, transferring, and reviewing one file.
- **Upload_Service**: The server-side capability that authorizes uploads, issues bounded transfer authorization, validates stored content, and returns receipts.
- **Upload_Policy**: The rules for supported categories, extensions, media types, and byte limits.
- **Upload_Submission**: One file, one optional description, one idempotency identifier, and the resulting status.
- **Dataset**: A CSV, JSON, or XLSX file with a maximum size of 10 MB (10,000,000 bytes).
- **Photo**: A JPEG, PNG, or WebP file with a maximum size of 10 MB (10,000,000 bytes).
- **Video**: An MP4 or WebM file with a maximum size of 100 MB (100,000,000 bytes).
- **File_Category**: Exactly one classification of Dataset, Photo, or Video.
- **Declared_Media_Type**: The media type supplied by the browser for the selected file.
- **Detected_Media_Type**: The media type determined from file signatures or format-aware content inspection.
- **Safe_Display_Name**: A filename representation with path components, control characters, and unsafe formatting removed.
- **Storage_Key**: A server-generated object identifier that does not derive path authority from an untrusted filename.
- **Durable_Storage**: Persistent object storage whose lifetime is independent of a Vercel function instance, deployment, or request.
- **Production_Mode**: A deployed configuration that enables durable uploads only when storage credentials and administrator authentication are available.
- **Demo_Mode**: A credential-free prototype configuration that performs local validation and simulates progress without transmitting or persisting file bytes.
- **Authorized_Administrator**: An authenticated user granted the upload permission by the Setu360 authorization boundary.
- **Upload_Receipt**: The successful result containing safe name, category, detected media type, byte size, completion time, identifier, and persistence mode.
- **Terminal_Status**: A status of Succeeded, Failed, Canceled, or Demo_Completed.
- **Assistive_Technology**: Software that consumes semantic labels, focus state, validation associations, progress, and live status announcements.

## Requirements

### Requirement 1: Dashboard Entry and Dialog

**User Story:** As an Authorized_Administrator, I want a visible upload action on the Dashboard, so that I can start a submission from the current analytics workflow.

#### Acceptance Criteria

1. WHILE an Authorized_Administrator is viewing the Dashboard, THE Dashboard SHALL display the Upload_Button immediately beside the Compare control.
2. WHEN an Authorized_Administrator activates the Upload_Button, THE Setu360_Platform SHALL open the Upload_Dialog without navigating away from the Dashboard.
3. WHILE the Upload_Dialog is open, THE Upload_Dialog SHALL identify datasets, photos, and videos as supported categories.
4. WHEN the Upload_Dialog opens, THE Upload_Dialog SHALL move keyboard focus to the dialog heading or first interactive control.
5. WHEN an Authorized_Administrator closes the Upload_Dialog, THE Upload_Dialog SHALL return keyboard focus to the Upload_Button.

### Requirement 2: Single-File Selection and Description

**User Story:** As an Authorized_Administrator, I want to select or drop one file and describe the submission, so that I can prepare upload context efficiently.

#### Acceptance Criteria

1. WHEN an Authorized_Administrator activates the file picker, THE Upload_Dialog SHALL permit selection of one file per Upload_Submission.
2. WHEN an Authorized_Administrator drops one file on the dropzone, THE Upload_Dialog SHALL select the dropped file for the Upload_Submission.
3. IF an Authorized_Administrator selects or drops more than one file, THEN THE Upload_Dialog SHALL reject the selection with a one-file-per-submission Validation_Error.
4. WHEN a file is selected, THE Upload_Dialog SHALL display the original filename, byte size, and detected File_Category.
5. WHERE an Authorized_Administrator provides a description, THE Upload_Dialog SHALL accept no more than 500 Unicode characters.
6. WHEN an Authorized_Administrator resets the Upload_Dialog, THE Upload_Dialog SHALL clear the selected file, description, validation messages, progress, and receipt.

### Requirement 3: Upload Policy and Category Detection

**User Story:** As an Authorized_Administrator, I want explicit type and size rules, so that I know which evidence can be accepted.

#### Acceptance Criteria

1. THE Upload_Policy SHALL classify CSV, JSON, and XLSX files as Dataset.
2. THE Upload_Policy SHALL classify JPEG, PNG, and WebP files as Photo.
3. THE Upload_Policy SHALL classify MP4 and WebM files as Video.
4. THE Upload_Policy SHALL limit each Dataset to 10,000,000 bytes.
5. THE Upload_Policy SHALL limit each Photo to 10,000,000 bytes.
6. THE Upload_Policy SHALL limit each Video to 100,000,000 bytes.
7. WHEN a file is selected, THE Setu360_Platform SHALL derive one File_Category from an allowed extension and media-type combination.
8. IF a file extension is unsupported, THEN THE Setu360_Platform SHALL reject the file with the supported extension list before reporting lower-priority size or media-type errors.
9. IF a Declared_Media_Type conflicts with the extension or detected signature, THEN THE Upload_Service SHALL reject the file with a media-type Validation_Error.
10. IF a file contains zero bytes, THEN THE Setu360_Platform SHALL reject the file as empty.
11. IF a file exceeds the category byte limit, THEN THE Setu360_Platform SHALL reject the file with the actual byte size and applicable limit.
12. WHILE no valid file is selected, THE Upload_Dialog SHALL keep the submit action disabled.
### Requirement 4: Transfer Lifecycle and Controls

**User Story:** As an Authorized_Administrator, I want progress and recovery controls, so that I can manage an upload through completion or interruption.

#### Acceptance Criteria

1. WHEN an Authorized_Administrator submits a valid Upload_Submission in Production_Mode, THE Upload_Service SHALL begin transfer to Durable_Storage.
2. WHILE a transfer is active, THE Upload_Dialog SHALL display status text, transferred bytes, total bytes, and percentage complete.
3. WHEN Durable_Storage accepts additional bytes, THE Upload_Dialog SHALL report a transferred byte count greater than or equal to the previous count and less than or equal to total bytes.
4. WHEN an Authorized_Administrator cancels an active transfer, THE Setu360_Platform SHALL abort the active transfer and assign Canceled status.
5. IF a canceled transfer created an incomplete or unfinalized durable object, THEN THE Upload_Service SHALL delete the unfinalized durable object before reporting cancellation cleanup complete.
6. IF a retryable network or storage failure occurs, THEN THE Upload_Dialog SHALL assign Failed status and present a retry action.
7. WHEN an Authorized_Administrator retries a Failed Upload_Submission, THE Upload_Service SHALL use the existing idempotency identifier and prevent creation of more than one successful durable object.
8. WHILE a transfer is active, THE Upload_Dialog SHALL prevent replacement of the selected file and duplicate submission.
9. WHEN a Terminal_Status is reached, THE Upload_Dialog SHALL provide a reset action for a new Upload_Submission.

### Requirement 5: Durable Storage and Safe Demo Fallback

**User Story:** As a platform operator, I want production uploads stored durably and credential-free demos handled safely, so that deployments do not silently lose or expose content.

#### Acceptance Criteria

1. WHILE Durable_Storage credentials are configured, THE Upload_Service SHALL persist accepted file bytes outside function-local and process-local filesystems.
2. WHEN durable persistence and final validation complete, THE Upload_Service SHALL assign Succeeded status.
3. IF durable persistence or final validation fails, THEN THE Upload_Service SHALL withhold Succeeded status.
4. WHEN an Upload_Submission reaches Succeeded status, THE Upload_Service SHALL return a durable object identifier independent of a runtime instance.
5. WHERE Durable_Storage credentials are absent in an allowed prototype environment, THE Setu360_Platform SHALL activate Demo_Mode.
6. WHILE the environment is configured for Demo_Mode, THE Upload_Dialog SHALL display that file bytes remain on the device and no durable upload occurs.
7. WHEN an Authorized_Administrator submits a valid Upload_Submission in Demo_Mode, THE Setu360_Platform SHALL simulate bounded progress without transmitting or persisting file bytes.
8. WHEN a Demo_Mode simulation completes, THE Setu360_Platform SHALL assign Demo_Completed status rather than Succeeded status.
9. IF Durable_Storage credentials are absent in Production_Mode, THEN THE Upload_Service SHALL disable submission and report a storage-configuration error.

### Requirement 6: Filename and Content Security

**User Story:** As a Setu360 administrator, I want uploaded content isolated and validated, so that uploads cannot control paths or execute in the application.

#### Acceptance Criteria

1. WHEN the Upload_Service accepts a filename, THE Upload_Service SHALL derive a Safe_Display_Name for display and audit fields.
2. WHEN the Upload_Service creates a Storage_Key, THE Upload_Service SHALL use a server-generated identifier and an allowlisted extension.
3. IF a filename contains path separators, traversal segments, control characters, or reserved-only content, THEN THE Upload_Service SHALL remove unsafe filename content before persistence.
4. WHEN transferred bytes reach Durable_Storage, THE Upload_Service SHALL verify the Detected_Media_Type against the Upload_Policy before assigning Succeeded status.
5. IF content inspection cannot confirm an allowed Detected_Media_Type, THEN THE Upload_Service SHALL delete or quarantine the object and assign Failed status.
6. THE Setu360_Platform SHALL store uploaded content as non-executable data without evaluating scripts, macros, formulas, HTML, or embedded application content.
7. THE Setu360_Platform SHALL keep uploaded objects private from unauthenticated public access.
8. WHEN the Upload_Service returns an error, THE Upload_Service SHALL omit storage credentials, internal filesystem paths, stack traces, and object-store authorization tokens.
9. WHEN an Upload_Submission completes, THE Upload_Service SHALL associate the authenticated actor identifier with the Upload_Receipt.

### Requirement 7: Authentication and Authorization

**User Story:** As a platform operator, I want upload operations restricted to administrators, so that untrusted visitors cannot store or retrieve content.

#### Acceptance Criteria

1. WHEN a user requests transfer authorization in Production_Mode, THE Upload_Service SHALL authenticate the user before issuing transfer authorization.
2. WHEN an authenticated user requests transfer authorization in Production_Mode, THE Upload_Service SHALL verify the upload permission before issuing transfer authorization.
3. IF authentication fails, THEN THE Upload_Service SHALL reject the request without issuing transfer authorization.
4. IF upload permission is absent, THEN THE Upload_Service SHALL reject the request without issuing transfer authorization.
5. WHEN the Upload_Service issues transfer authorization, THE Upload_Service SHALL bind the authorization to one Storage_Key, allowed media types, maximum byte size, and expiration time.
6. WHEN the Upload_Service finalizes an upload, THE Upload_Service SHALL repeat authentication and upload-permission checks.
7. WHERE Demo_Mode is enabled, THE Setu360_Platform SHALL limit Demo_Mode activation to an explicit non-production configuration.
8. WHILE Production_Mode lacks any configured authentication method, THE Setu360_Platform SHALL keep the Upload_Button disabled with an administrator-access explanation.

### Requirement 8: Receipt, Privacy, and User Feedback

**User Story:** As an Authorized_Administrator, I want an accurate completion receipt and privacy guidance, so that I understand the outcome and handling of the selected file.

#### Acceptance Criteria

1. WHEN an Upload_Submission reaches Succeeded status, THE Upload_Dialog SHALL display an Upload_Receipt containing Safe_Display_Name, File_Category, Detected_Media_Type, byte size, completion time, identifier, and durable persistence mode.
2. WHEN an Upload_Submission reaches Demo_Completed status, THE Upload_Dialog SHALL display an Upload_Receipt containing Safe_Display_Name, File_Category, Declared_Media_Type, byte size, completion time, local demo identifier, and non-persistent mode.
3. WHEN an Upload_Receipt displays a completion time, THE Upload_Dialog SHALL render the time in the user's locale and preserve an ISO 8601 value for programmatic use.
4. WHILE the Upload_Dialog is open, THE Upload_Dialog SHALL state that only authorized administrative content should be selected.
5. WHILE the Upload_Dialog is open, THE Upload_Dialog SHALL state whether the current mode persists file bytes.
6. IF an upload fails validation or transfer, THEN THE Upload_Dialog SHALL display a corrective error associated with the affected file or action.
7. WHEN an Upload_Submission status changes, THE Upload_Dialog SHALL announce the new status through a non-interrupting live region.

### Requirement 9: Accessibility and Responsive Behavior

**User Story:** As an Authorized_Administrator using a keyboard, mobile device, or Assistive_Technology, I want an operable dialog, so that I can complete an upload without a specific input method.

#### Acceptance Criteria

1. THE Upload_Dialog SHALL provide keyboard-operable controls for opening, selecting, describing, submitting, canceling, retrying, resetting, and closing.
2. THE Upload_Dialog SHALL provide a visible focus indicator for every interactive control.
3. WHILE the Upload_Dialog is open, THE Upload_Dialog SHALL keep keyboard focus within the dialog except for browser-level controls.
4. WHEN an Authorized_Administrator presses Escape outside an active transfer, THE Upload_Dialog SHALL close.
5. IF an Authorized_Administrator presses Escape during an active transfer, THEN THE Upload_Dialog SHALL request cancellation confirmation.
6. THE Upload_Dialog SHALL expose programmatic labels, description limits, validation associations, progress values, and status messages to Assistive_Technology.
7. WHILE the viewport width is at least 320 CSS pixels, THE Upload_Dialog SHALL fit primary content without horizontal page scrolling.
8. WHILE the viewport height cannot contain the Upload_Dialog, THE Upload_Dialog SHALL provide an internal vertical scroll region with reachable controls.
9. WHILE drag-and-drop is unavailable on a device, THE Upload_Dialog SHALL preserve the file-picker workflow.

## Assumptions and Scope Boundaries

- Upload completion stores an isolated object and receipt; upload completion does not ingest datasets into analytics, publish media, or modify scores.
- Production implementation assumes a future or existing authentication adapter can provide an actor identifier and upload permission. The feature fails closed when that adapter is unavailable in production.
- The initial durable adapter targets private Vercel Blob client uploads; an equivalent adapter may replace Vercel Blob without changing domain validation or dialog behavior.
- Demo_Mode is a safe interaction prototype, not a persistence substitute, and does not claim that file bytes were uploaded.
- Malware scanning, dataset schema ingestion, media transcoding, upload history, object retention policy, and reviewer workflows remain outside this feature.
