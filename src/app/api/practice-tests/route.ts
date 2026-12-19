import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import { practiceTestBookings, practiceTests } from "@/db/schema";
import { apiAuth, jsonError } from "@/server/auth/api";
import { isGuardian } from "@/server/auth/session";
import { readJson } from "../_lib/http";
import { passed, readyForTest } from "../_lib/progress-calc";

export const dynamic = "force-dynamic";

const body = z
  .object({ score: z.number().int().min(0), total: z.number().int().min(1).max(200) })
  .refine((b) => b.score <= b.total, { message: "score cannot be more than total", path: ["score"] });

export async function GET() {
  const auth = await apiAuth(["student"]);
  if (auth instanceof Response) return auth;
  const db = await getDb();
  const rows = await db.select().from(practiceTests).where(eq(practiceTests.studentId, auth.sub)).orderBy(desc(practiceTests.takenAt));
  const scheduled = await db
    .select({ id: practiceTestBookings.id, scheduledFor: practiceTestBookings.scheduledFor })
    .from(practiceTestBookings)
    .where(and(eq(practiceTestBookings.studentId, auth.sub), isNull(practiceTestBookings.completedAt)))
    .orderBy(asc(practiceTestBookings.scheduledFor));
  return Response.json({
    scheduled,
    readyForTest: readyForTest(rows),
    tests: rows.map((t) => ({ id: t.id, score: t.score, total: t.total, takenAt: t.takenAt, passed: passed(t) })),
  });
}

/** Record a finished practice test. */
export async function POST(req: Request) {
  const auth = await apiAuth(["student"]);
  if (auth instanceof Response) return auth;
  // A parent can look around, but the practice record is the learner's own.
  if (isGuardian(auth)) return jsonError("Practice results are recorded for the learner only.", 403);
  const input = await readJson(req, body);
  if (input instanceof Response) return input;
  const db = await getDb();
  const [row] = await db.insert(practiceTests).values({ studentId: auth.sub, score: input.score, total: input.total }).returning();
  // Taking a test completes the earliest scheduled one, if any.
  const [pending] = await db
    .select({ id: practiceTestBookings.id })
    .from(practiceTestBookings)
    .where(and(eq(practiceTestBookings.studentId, auth.sub), isNull(practiceTestBookings.completedAt)))
    .orderBy(asc(practiceTestBookings.scheduledFor))
    .limit(1);
  if (pending) await db.update(practiceTestBookings).set({ completedAt: new Date() }).where(eq(practiceTestBookings.id, pending.id));
  const all = await db.select().from(practiceTests).where(eq(practiceTests.studentId, auth.sub));
  return Response.json({ test: { id: row!.id, score: row!.score, total: row!.total, takenAt: row!.takenAt, passed: passed(row!) }, readyForTest: readyForTest(all) }, { status: 201 });
}
