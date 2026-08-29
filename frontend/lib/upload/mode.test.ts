import { describe, expect, it } from "vitest";
import { loadUploadCapability, resolveUploadMode } from "./mode";

describe("upload deployment mode", () => {
  it("uses production only when storage and administrator access are configured", () => {
    expect(
      resolveUploadMode({
        runtime: "production",
        demoEnabled: false,
        storageConfigured: true,
        authorizerConfigured: true,
      }),
    ).toBe("production");

    const disabled = loadUploadCapability({ NODE_ENV: "production" });
    expect(disabled).toMatchObject({
      mode: "disabled",
      uploadEnabled: false,
      persistsFileBytes: false,
      issues: [
        "storage_not_configured",
        "administrator_access_not_configured",
      ],
    });
  });

  it("allows demo only when explicitly enabled in a known non-production runtime", () => {
    expect(
      loadUploadCapability({
        NODE_ENV: "development",
        UPLOAD_DEMO_MODE: "true",
      }),
    ).toMatchObject({ mode: "demo", uploadEnabled: true, persistsFileBytes: false });

    for (const NODE_ENV of ["production", undefined, "preview"]) {
      expect(loadUploadCapability({ NODE_ENV, UPLOAD_DEMO_MODE: "true" }).mode).toBe(
        "disabled",
      );
    }
  });

  it("returns client-safe capability data without environment secrets", () => {
    const secret = "private-storage-token";
    const capability = loadUploadCapability({
      NODE_ENV: "production",
      BLOB_READ_WRITE_TOKEN: secret,
      UPLOAD_AUTHORIZER_CONFIGURED: " TRUE ",
    });

    expect(capability).toMatchObject({
      mode: "production",
      authenticationAvailable: true,
      persistsFileBytes: true,
      issues: [],
    });
    expect(JSON.stringify(capability)).not.toContain(secret);
    expect(Object.isFrozen(capability)).toBe(true);
  });
});
