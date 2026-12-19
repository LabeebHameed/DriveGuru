import "server-only";
import { and, asc, eq, gte, lt } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses, enrollments, lessons, users } from "@/db/schema";

/** The instructor's lessons for today (server-local day), earliest first. */
export async function getTodaysLessons(instructorId: string) {
  const db = await getDb();
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  return db
    .select({
      id: lessons.id,
      startsAt: lessons.startsAt,
      durationMinutes: lessons.durationMinutes,
      status: lessons.status,
      student: users.name, lessonCount: courses.lessonCount,
    })
    .from(lessons)
    .innerJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .innerJoin(courses, eq(courses.id, enrollments.courseId))
    .innerJoin(users, eq(users.id, enrollments.studentId))
    .where(and(eq(lessons.instructorId, instructorId), gte(lessons.startsAt, start), lt(lessons.startsAt, end)))
    .orderBy(asc(lessons.startsAt));
}
