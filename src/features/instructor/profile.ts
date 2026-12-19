import "server-only";
import { and, asc, eq, gte, lt } from "drizzle-orm";
import { getDb } from "@/db/client";
import { instructorLeave, lessons, enrollments, users } from "@/db/schema";
import { schoolDay } from "@/features/student/report";
import { summarize, type StatLesson } from "./profile-stats";

const IST_MS = 330 * 60_000;

/** Profile, this month's numbers and upcoming leave for the instructor profile page. */
export async function getInstructorProfile(id: string, now = new Date()) {
  const db = await getDb();
  const [user] = await db.select({ name: users.name, email: users.email, phone: users.phone, shift: users.shift }).from(users).where(eq(users.id, id));
  if (!user) throw new Error("Instructor profile unavailable");
  const ist = new Date(now.getTime() + IST_MS);
  const monthStart = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - IST_MS);
  // The week chart can start in the previous month, so read from the earlier of the two.
  const weekStart = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() - ((ist.getUTCDay() + 6) % 7)) - IST_MS);
  const from = weekStart < monthStart ? weekStart : monthStart;
  const rows: StatLesson[] = await db
    .select({
      startsAt: lessons.startsAt, durationMinutes: lessons.durationMinutes, status: lessons.status,
      driveStartedAt: lessons.driveStartedAt, driveEndedAt: lessons.driveEndedAt, studentId: enrollments.studentId,
    })
    .from(lessons)
    .innerJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .where(and(eq(lessons.instructorId, id), gte(lessons.startsAt, from), lt(lessons.startsAt, new Date(weekStart.getTime() + 7 * 86_400_000))));
  const leave = await db.select({ from: instructorLeave.fromDate, to: instructorLeave.toDate, reason: instructorLeave.reason })
    .from(instructorLeave).where(and(eq(instructorLeave.instructorId, id), gte(instructorLeave.toDate, schoolDay(now)))).orderBy(asc(instructorLeave.fromDate)).limit(3);
  return { user, stats: summarize(rows, now), leave };
}
