import "server-only";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";

/** The signed-in learner's contact details. */
export const getStudentProfile = cache(async (id: string) => {
  const db = await getDb();
  const [row] = await db.select({ name: users.name, email: users.email, phone: users.phone }).from(users).where(eq(users.id, id)).limit(1);
  if (!row) throw new Error("Student profile unavailable");
  return row;
});

/** The parent's name for a guardian session ("Parent" when the school has none on file). */
export const getGuardianName = cache(async (studentId: string) => {
  const db = await getDb();
  const [row] = await db.select({ name: users.guardianName }).from(users).where(eq(users.id, studentId)).limit(1);
  return row?.name?.trim() || "Parent";
});
