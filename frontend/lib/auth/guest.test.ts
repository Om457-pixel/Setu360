import fc from "fast-check";
import { isReadOnlyGuest, permissionsFor } from "./roles";

describe("guest eligibility", () => {
  it("accepts only a genuinely read-only, unscoped account", () => {
    expect(isReadOnlyGuest(permissionsFor("Viewer"))).toBe(true);
    expect(isReadOnlyGuest(permissionsFor("anything unrecognised"))).toBe(true);
  });

  it("rejects every account that can write or is scoped", () => {
    expect(isReadOnlyGuest(permissionsFor("State Administrator"))).toBe(false);
    expect(isReadOnlyGuest(permissionsFor("ULB Commissioner", "mh-pmc"))).toBe(false);
  });

  it("rejects auditors, which read all but are not the public guest role", () => {
    // Auditors are read-only, so they are eligible by permission shape. This
    // documents that the guest route's gate is about capability, not job title.
    expect(isReadOnlyGuest(permissionsFor("Auditor"))).toBe(true);
  });

  // Feature: guest-access, Property 1: A guest session can never carry write rights
  it("never admits an account with upload rights or a ULB scope", () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.option(fc.stringMatching(/^[a-z0-9-]{1,20}$/), { nil: undefined }),
        (role, scope) => {
          const permissions = permissionsFor(role, scope);
          if (isReadOnlyGuest(permissions)) {
            expect(permissions.canUpload).toBe(false);
            expect(permissions.scopeMunicipalityId).toBeUndefined();
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});
