"use server";

import { and, eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { env } from "@/server/env";
import { z } from "zod";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { verifyPassword } from "@/server/auth/password";
import { homeForRole } from "@/server/auth/roles";
import { endSession, startSession } from "@/server/auth/session";

export type LoginState = { error?: string };

const credentials = z.object({ email: z.email(), password: z.string().min(1) });

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = credentials.safeParse({
    email: String(formData.get("email") ?? "").trim().toLowerCase(),
    password: String(formData.get("password") ?? ""),
  });
  const invalid = { error: "Wrong email or password." };
  if (!parsed.success) return invalid;

  const db = await getDb();
  const [user] = await db.select().from(users).where(eq(users.email, parsed.data.email)).limit(1);
  if (user) {
    if (!user.active || !(await verifyPassword(parsed.data.password, user.passwordHash))) return invalid;
    await startSession(user);
    redirect(homeForRole(user.role));
  }

  // No account with this email: it may be a parent's. A guardian email opens the learner's own account
  // with the learner's password; with siblings on one email, the password picks the child.
  const children = await db
    .select()
    .from(users)
    .where(and(eq(users.active, true), eq(users.role, "student"), sql`lower(${users.guardianEmail}) = ${parsed.data.email}`));
  for (const child of children) {
    if (await verifyPassword(parsed.data.password, child.passwordHash)) {
      await startSession(child, { viewer: "guardian" });
      redirect(homeForRole(child.role));
    }
  }
  return invalid;
}

export async function logout() {
  await endSession();
  redirect(env.adminPreview ? "/login/preview/closed" : "/login");
}
