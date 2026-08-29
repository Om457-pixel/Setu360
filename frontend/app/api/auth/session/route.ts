import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { isReadOnlyGuest, permissionsFor } from "@/lib/auth/roles";
import { SESSION_COOKIE, toPublicUser, verifySession } from "@/lib/auth/session";
import { findUser, loadAuthConfig } from "@/lib/auth/users";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Reports who is signed in and what they may do. Returns no secrets and never
 * sets a cookie. The UI uses `permissions` to hide what it must not offer;
 * the middleware enforces the same rules on the server.
 */
export async function GET() {
  const config = loadAuthConfig();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await verifySession(token, config.secret);

  const guestUsername = process.env.SETU360_GUEST_USERNAME ?? "guest.demo";
  const guest = config.configured ? findUser(config.users, guestUsername) : undefined;
  const guestAvailable =
    guest !== undefined &&
    isReadOnlyGuest(permissionsFor(guest.role, guest.municipalityId));

  return NextResponse.json(
    {
      authConfigured: config.configured,
      authenticated: session !== null,
      user: session ? toPublicUser(session) : null,
      permissions: session ? permissionsFor(session.role, session.scope) : null,
      guestAvailable,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
