/**
 * Role model. Roles are written in plain language in `SETU360_USERS`
 * ("State Administrator", "ULB Commissioner", "Auditor") and normalised here to
 * a closed set. Anything unrecognised falls back to the least privileged role,
 * so a typo can never widen access.
 */
export type Role = "state_admin" | "ulb_commissioner" | "auditor" | "viewer";

export interface Permissions {
  readonly role: Role;
  /** May submit evidence through the upload workspace. */
  readonly canUpload: boolean;
  /** May open any ULB scorecard, not just the one in scope. */
  readonly canViewAllUlbs: boolean;
  /** May run signature verification on filings. */
  readonly canVerify: boolean;
  /** Municipality this actor is limited to, when scoped. */
  readonly scopeMunicipalityId?: string;
}

export function normaliseRole(raw: string | undefined): Role {
  const value = (raw ?? "").trim().toLowerCase();
  if (value.length === 0) return "viewer";
  if (value === "state_admin" || value === "ulb_commissioner" || value === "auditor") {
    return value;
  }
  if (value.includes("commissioner") || value.includes("ulb")) return "ulb_commissioner";
  if (value.includes("audit")) return "auditor";
  if (value.includes("admin") || value.includes("state")) return "state_admin";
  return "viewer";
}

/**
 * A commissioner without a municipality is not scoped to anything, so rather
 * than guess, they drop to read-only. Auditors never upload by definition.
 */
export function permissionsFor(
  rawRole: string | undefined,
  municipalityId?: string,
): Permissions {
  const role = normaliseRole(rawRole);
  const scope = municipalityId?.trim();

  switch (role) {
    case "state_admin":
      return { role, canUpload: true, canViewAllUlbs: true, canVerify: true };
    case "ulb_commissioner":
      if (!scope) {
        return { role: "viewer", canUpload: false, canViewAllUlbs: true, canVerify: false };
      }
      return {
        role,
        canUpload: true,
        canViewAllUlbs: false,
        canVerify: true,
        scopeMunicipalityId: scope,
      };
    case "auditor":
      return { role, canUpload: false, canViewAllUlbs: true, canVerify: true };
    default:
      return { role: "viewer", canUpload: false, canViewAllUlbs: true, canVerify: false };
  }
}

/** Route prefixes each permission set is allowed to open. */
export function canOpenPath(permissions: Permissions, pathname: string): boolean {
  if (pathname === "/upload" || pathname.startsWith("/upload/")) {
    return permissions.canUpload;
  }
  if (pathname.startsWith("/ulb/")) {
    if (permissions.canViewAllUlbs) return true;
    const id = pathname.slice("/ulb/".length).split("/")[0];
    return id === permissions.scopeMunicipalityId;
  }
  return true;
}

/**
 * A guest account must be able to read everything and change nothing. The guest
 * sign-in route refuses to issue a session unless this holds, so mislabelling an
 * account in `SETU360_USERS` cannot turn the public demo entry into a write path.
 */
export function isReadOnlyGuest(permissions: Permissions): boolean {
  return (
    permissions.canUpload === false &&
    permissions.scopeMunicipalityId === undefined &&
    permissions.canViewAllUlbs === true
  );
}

export const ROLE_LABEL: Readonly<Record<Role, string>> = Object.freeze({
  state_admin: "State Administrator",
  ulb_commissioner: "ULB Commissioner",
  auditor: "Auditor",
  viewer: "Viewer",
});
