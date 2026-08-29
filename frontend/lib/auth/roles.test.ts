import fc from "fast-check";
import { canOpenPath, normaliseRole, permissionsFor, type Role } from "./roles";

describe("role normalisation", () => {
  it("maps the labels used in SETU360_USERS", () => {
    expect(normaliseRole("State Administrator")).toBe("state_admin");
    expect(normaliseRole("ULB Commissioner")).toBe("ulb_commissioner");
    expect(normaliseRole("Municipal Commissioner")).toBe("ulb_commissioner");
    expect(normaliseRole("Auditor")).toBe("auditor");
    expect(normaliseRole("Third-party audit team")).toBe("auditor");
  });

  it("accepts machine keys unchanged", () => {
    for (const role of ["state_admin", "ulb_commissioner", "auditor"] as const) {
      expect(normaliseRole(role)).toBe(role);
    }
  });

  // Feature: role-based-access, Property 1: Unknown roles never gain privilege
  it("falls back to the least privileged role for anything unrecognised", () => {
    fc.assert(
      fc.property(fc.string(), (raw) => {
        const role = normaliseRole(raw);
        const permissions = permissionsFor(raw);
        // Only recognised wording may unlock upload rights.
        if (permissions.canUpload) {
          expect(["state_admin", "ulb_commissioner"]).toContain(role);
        }
        expect(["state_admin", "ulb_commissioner", "auditor", "viewer"]).toContain(role);
      }),
      { numRuns: 300 },
    );
  });
});

describe("permissions", () => {
  it("gives state administrators state-wide rights", () => {
    const permissions = permissionsFor("State Administrator");
    expect(permissions).toEqual({
      role: "state_admin",
      canUpload: true,
      canViewAllUlbs: true,
      canVerify: true,
    });
  });

  it("scopes commissioners to their own ULB", () => {
    const permissions = permissionsFor("ULB Commissioner", "mh-pmc");
    expect(permissions.canViewAllUlbs).toBe(false);
    expect(permissions.scopeMunicipalityId).toBe("mh-pmc");
    expect(permissions.canUpload).toBe(true);
  });

  it("demotes a commissioner with no municipality to read-only", () => {
    const permissions = permissionsFor("ULB Commissioner");
    expect(permissions.role).toBe("viewer");
    expect(permissions.canUpload).toBe(false);
    expect(permissions.scopeMunicipalityId).toBeUndefined();
  });

  it("keeps auditors read-only", () => {
    const permissions = permissionsFor("Auditor");
    expect(permissions.canUpload).toBe(false);
    expect(permissions.canVerify).toBe(true);
    expect(permissions.canViewAllUlbs).toBe(true);
  });
});

describe("route gating", () => {
  const admin = permissionsFor("State Administrator");
  const commissioner = permissionsFor("ULB Commissioner", "mh-pmc");
  const auditor = permissionsFor("Auditor");

  it("restricts the upload workspace to accounts that file data", () => {
    expect(canOpenPath(admin, "/upload")).toBe(true);
    expect(canOpenPath(commissioner, "/upload")).toBe(true);
    expect(canOpenPath(auditor, "/upload")).toBe(false);
    expect(canOpenPath(auditor, "/upload/anything")).toBe(false);
  });

  it("limits a scoped account to its own scorecard", () => {
    expect(canOpenPath(commissioner, "/ulb/mh-pmc")).toBe(true);
    expect(canOpenPath(commissioner, "/ulb/mh-nmmc")).toBe(false);
    expect(canOpenPath(admin, "/ulb/mh-nmmc")).toBe(true);
    expect(canOpenPath(auditor, "/ulb/mh-nmmc")).toBe(true);
  });

  it("leaves state-wide benchmarking pages open to every signed-in role", () => {
    for (const permissions of [admin, commissioner, auditor]) {
      for (const path of ["/dashboard", "/compare", "/plan", "/alerts", "/integrity", "/funds", "/map"]) {
        expect(canOpenPath(permissions, path)).toBe(true);
      }
    }
  });

  // Feature: role-based-access, Property 2: Scoped accounts cannot reach another ULB
  it("never lets a scoped account open a different ULB, whatever the id", () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[a-z0-9-]{1,20}$/),
        fc.stringMatching(/^[a-z0-9-]{1,20}$/),
        (own, other) => {
          const scoped = permissionsFor("ULB Commissioner", own);
          expect(canOpenPath(scoped, `/ulb/${own}`)).toBe(true);
          if (other !== own) {
            expect(canOpenPath(scoped, `/ulb/${other}`)).toBe(false);
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});
