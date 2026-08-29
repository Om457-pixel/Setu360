import { NextResponse, type NextRequest } from "next/server";
import { canOpenPath, permissionsFor } from "@/lib/auth/roles";
import { SESSION_COOKIE, verifySession } from "@/lib/auth/session";

/**
 * Gates the workspace routes on a valid signed session. The signature is
 * verified here (not merely checked for presence), so a forged cookie is
 * rejected before any page renders.
 *
 * When `SETU360_SESSION_SECRET` is absent the deployment has no accounts at all,
 * so the read-only prototype stays reachable instead of locking everyone out.
 */
const PROTECTED_PREFIXES = [
  "/dashboard",
  "/municipalities",
  "/compare",
  "/plan",
  "/funds",
  "/map",
  "/integrity",
  "/alerts",
  "/copilot",
  "/upload",
  "/ulb",
];

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function safeNextPath(value: string | null): string {
  // Only same-origin absolute paths are accepted, to block open redirects.
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  return value;
}

export async function middleware(request: NextRequest) {
  const secret = process.env.SETU360_SESSION_SECRET;
  const { pathname, search, searchParams } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = await verifySession(token, secret);

  if (pathname === "/login") {
    if (session) {
      return NextResponse.redirect(
        new URL(safeNextPath(searchParams.get("next")), request.url),
      );
    }
    return NextResponse.next();
  }

  if (pathname === "/no-access") return NextResponse.next();

  if (session) {
    // Role limits are enforced here, not only hidden in the UI.
    const permissions = permissionsFor(session.role, session.scope);
    if (!canOpenPath(permissions, pathname)) {
      const denied = request.nextUrl.clone();
      denied.pathname = "/no-access";
      denied.search = "";
      denied.searchParams.set("path", pathname);
      denied.searchParams.set("role", permissions.role);
      if (permissions.scopeMunicipalityId) {
        denied.searchParams.set("scope", permissions.scopeMunicipalityId);
      }
      return NextResponse.redirect(denied);
    }
    return NextResponse.next();
  }

  if (!secret || !isProtected(pathname)) return NextResponse.next();

  const login = request.nextUrl.clone();
  login.pathname = "/login";
  login.search = "";
  login.searchParams.set("next", `${pathname}${search}`);
  const response = NextResponse.redirect(login);
  if (token) response.cookies.delete(SESSION_COOKIE);
  return response;
}

export const config = {
  matcher: [
    "/login",
    "/no-access",
    "/dashboard/:path*",
    "/municipalities/:path*",
    "/compare/:path*",
    "/plan/:path*",
    "/funds/:path*",
    "/map/:path*",
    "/integrity/:path*",
    "/alerts/:path*",
    "/copilot/:path*",
    "/upload/:path*",
    "/ulb/:path*",
  ],
};
