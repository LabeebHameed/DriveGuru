import "server-only";
import { and, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import { getDb } from "@/db/client";
import { enrollments, lessons, notifications } from "@/db/schema";
import { formatDateTime } from "@/lib/format";
import { istAt } from "./rules";

/** The office button and scheduled job can run together. Claim and notify in one transaction. */
export async function sendDayBeforeReminders(now: Date = new Date()): Promise<{ sent: number }> {
  const start = istAt(now, 24);
  const end = istAt(now, 48);
  const db = await getDb();
  return db.transaction(async (tx) => {
    const due = await tx
      .select({ id: lessons.id, startsAt: lessons.startsAt, pickupAddress: lessons.pickupAddress, studentId: enrollments.studentId })
      .from(lessons)
      .innerJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
      .where(and(eq(lessons.status, "scheduled"), isNull(lessons.reminderSentAt), gte(lessons.startsAt, start), lt(lessons.startsAt, end)))
      .orderBy(lessons.id)
      .for("update", { of: lessons });
    if (!due.length) return { sent: 0 };
    await tx.insert(notifications).values(due.map(l => ({
      userId: l.studentId,
      kind: "lesson_reminder" as const,
      title: "Lesson tomorrow",
      body: `Your lesson is on ${formatDateTime(l.startsAt)}${l.pickupAddress ? `, pickup from ${l.pickupAddress}` : ""}.`,
      href: "/student",
    })));
    await tx.update(lessons).set({ reminderSentAt: now }).where(inArray(lessons.id, due.map(l => l.id)));
    return { sent: due.length };
  });
}
