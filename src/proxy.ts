import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/server/env";
import { canAccess, homeForRole } from "@/server/auth/roles";
import { SESSION_COOKIE, verifySession } from "@/server/auth/token";

/**
 * Optimistic auth check: signed-out visitors go to /login, and a role outside its own area is
 * sent to its home. Pages still call `requireRole()`.
 */
export async function proxy(request: NextRequest) {
  const session = await verifySession(request.cookies.get(SESSION_COOKIE)?.value, env.sessionSecret);
  const isApi = request.nextUrl.pathname.startsWith("/api/");
  if (!session) {
    return isApi ? NextResponse.json({ error: "Not signed in" }, { status: 401 }) : NextResponse.redirect(new URL("/login", request.url));
  }
  if (!canAccess(session.role, request.nextUrl.pathname)) {
    return NextResponse.redirect(new URL(homeForRole(session.role), request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!login|share|api/cron|_next/static|_next/image|favicon\\.ico|icon|manifest\\.webmanifest|sw\\.js).*)"],
};
