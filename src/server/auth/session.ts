import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "@/server/env";
import { homeForRole, type Role } from "./roles";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession, verifySession, type SessionPayload, type Viewer } from "./token";

export async function startSession(user: { id: string; role: Role }, options?: { viewer?: Viewer }) {
  const token = await signSession({ ...user, viewer: options?.viewer }, env.sessionSecret);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** The current session, or null when signed out. */
export const getSession = cache(async (): Promise<SessionPayload | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const session = await verifySession(token, env.sessionSecret);
  if (!session) return null;
  // A signed cookie may outlive its account or a change of demo database.
  const db = await getDb();
  const [account] = await db.select({ role: users.role, active: users.active }).from(users).where(eq(users.id, session.sub));
  return account?.active && account.role === session.role ? session : null;
});

/** Page guard: signed-out users go to /login, other roles to their own home. Returns the session. */
export async function requireRole(role: Role): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== role) redirect(homeForRole(session.role));
  return session;
}

/** Whether the session belongs to a parent viewing the learner's account (they cannot e-sign). */
export const isGuardian = (session: Pick<SessionPayload, "viewer">) => session.viewer === "guardian";
