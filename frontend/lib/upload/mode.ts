import type { UploadMode } from "./types";

export interface UploadModeInputs {
  readonly runtime?: string;
  readonly demoEnabled: boolean;
  readonly storageConfigured: boolean;
  readonly authorizerConfigured: boolean;
}

export interface UploadServerEnvironment {
  readonly [name: string]: string | undefined;
  readonly NODE_ENV?: string;
  readonly UPLOAD_DEMO_MODE?: string;
  readonly BLOB_READ_WRITE_TOKEN?: string;
  readonly UPLOAD_AUTHORIZER_CONFIGURED?: string;
}

export type UploadCapabilityIssue =
  | "storage_not_configured"
  | "administrator_access_not_configured"
  | "demo_not_enabled"
  | "runtime_not_explicitly_non_production";

export interface UploadCapability {
  readonly mode: UploadMode;
  readonly uploadEnabled: boolean;
  readonly authenticationAvailable: boolean;
  readonly persistsFileBytes: boolean;
  readonly privacyNotice: string;
  readonly issues: readonly UploadCapabilityIssue[];
}

const isExplicitTrue = (value: string | undefined): boolean =>
  value?.trim().toLowerCase() === "true";

const isConfigured = (value: string | undefined): boolean =>
  typeof value === "string" && value.trim().length > 0;

const isExplicitNonProduction = (runtime: string | undefined): boolean =>
  runtime === "development" || runtime === "test";

export function resolveUploadMode(inputs: UploadModeInputs): UploadMode {
  if (inputs.storageConfigured && inputs.authorizerConfigured) {
    return "production";
  }
  if (inputs.demoEnabled && isExplicitNonProduction(inputs.runtime)) {
    return "demo";
  }
  return "disabled";
}
function disabledIssues(inputs: UploadModeInputs): readonly UploadCapabilityIssue[] {
  if (inputs.runtime === "production") {
    return Object.freeze([
      ...(!inputs.storageConfigured ? ["storage_not_configured" as const] : []),
      ...(!inputs.authorizerConfigured
        ? ["administrator_access_not_configured" as const]
        : []),
    ]);
  }
  return Object.freeze([
    inputs.runtime === "development" || inputs.runtime === "test"
      ? "demo_not_enabled"
      : "runtime_not_explicitly_non_production",
  ]);
}

export function createUploadCapability(inputs: UploadModeInputs): UploadCapability {
  const mode = resolveUploadMode(inputs);
  if (mode === "production") {
    return Object.freeze({
      mode,
      uploadEnabled: true,
      authenticationAvailable: true,
      persistsFileBytes: true,
      privacyNotice:
        "Authorized administrative files are uploaded to private durable storage.",
      issues: Object.freeze([]),
    });
  }
  if (mode === "demo") {
    return Object.freeze({
      mode,
      uploadEnabled: true,
      authenticationAvailable: inputs.authorizerConfigured,
      persistsFileBytes: false,
      privacyNotice:
        "Demo mode keeps file bytes on this device and does not upload or persist them.",
      issues: Object.freeze([]),
    });
  }
  return Object.freeze({
    mode,
    uploadEnabled: false,
    authenticationAvailable: inputs.authorizerConfigured,
    persistsFileBytes: false,
    privacyNotice:
      "Uploads are disabled because durable storage or administrator access is unavailable.",
    issues: disabledIssues(inputs),
  });
}

/** Reads private server environment values and returns only client-safe capability data. */
export function loadUploadCapability(
  environment: UploadServerEnvironment = process.env,
): UploadCapability {
  return createUploadCapability({
    runtime: environment.NODE_ENV,
    demoEnabled: isExplicitTrue(environment.UPLOAD_DEMO_MODE),
    storageConfigured: isConfigured(environment.BLOB_READ_WRITE_TOKEN),
    authorizerConfigured: isExplicitTrue(environment.UPLOAD_AUTHORIZER_CONFIGURED),
  });
}
