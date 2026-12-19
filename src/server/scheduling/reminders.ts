import "server-only";
import { and, eq, gte, isNull, lt } from "drizzle-orm";
import { getDb } from "@/db/client";
import { enrollments, lessons } from "@/db/schema";
import { formatDateTime } from "@/lib/format";
import { notify } from "@/server/notify";

/** Remind every learner with a scheduled lesson tomorrow (once per lesson). Returns how many were sent. */
export async function sendDayBeforeReminders(now: Date = new Date()): Promise<{ sent: number }> {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() + 1);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  const db = await getDb();
  const due = await db
    .select({ id: lessons.id, startsAt: lessons.startsAt, pickupAddress: lessons.pickupAddress, studentId: enrollments.studentId })
    .from(lessons)
    .innerJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .where(and(eq(lessons.status, "scheduled"), isNull(lessons.reminderSentAt), gte(lessons.startsAt, start), lt(lessons.startsAt, end)));

  for (const l of due) {
    await notify(l.studentId, {
      kind: "lesson_reminder",
      title: "Lesson tomorrow",
      body: `Your lesson is on ${formatDateTime(l.startsAt)}${l.pickupAddress ? `, pickup from ${l.pickupAddress}` : ""}.`,
      href: "/student",
    });
    await db.update(lessons).set({ reminderSentAt: now }).where(eq(lessons.id, l.id));
  }
  return { sent: due.length };
}
