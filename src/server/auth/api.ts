import "server-only";
import { NextResponse } from "next/server";
import type { Role } from "./roles";
import { getSession } from "./session";
import type { SessionPayload } from "./token";

/**
 * Route-handler guard. Returns the session, or a 401/403 JSON response to return as-is:
 *   const auth = await apiAuth(["student", "admin"]); if (auth instanceof Response) return auth;
 */
export async function apiAuth(roles: Role[]): Promise<SessionPayload | Response> {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (!roles.includes(session.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return session;
}

export const jsonError = (error: string, status = 400, extra?: Record<string, unknown>) => NextResponse.json({ error, ...extra }, { status });
