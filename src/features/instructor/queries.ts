import { schoolBounds } from "@/features/student/report";
import "server-only";
import { and, asc, eq, gte, lt, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses, enrollments, lessonNotes, lessons, users } from "@/db/schema";

/** The instructor's lessons for today (Pune time), earliest first. */
export async function getTodaysLessons(instructorId: string) {
  return getRouteLessons(instructorId, new Date());
}

export async function getRouteLessons(instructorId: string, date: Date) {
  const db = await getDb();
  const { start, end } = schoolBounds(date);

  return db
    .select({
      id: lessons.id, stops: lessons.stops,
      startsAt: lessons.startsAt,
      durationMinutes: lessons.durationMinutes,
      status: lessons.status,
      noted: sql<boolean>`${lessonNotes.id} is not null`,
      student: users.name, vehicleType: courses.vehicleType, lessonCount: courses.lessonCount,
    })
    .from(lessons)
    .innerJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .innerJoin(courses, eq(courses.id, enrollments.courseId))
    .innerJoin(users, eq(users.id, enrollments.studentId))
    .leftJoin(lessonNotes, eq(lessonNotes.lessonId, lessons.id))
    .where(and(eq(lessons.instructorId, instructorId), gte(lessons.startsAt, start), lt(lessons.startsAt, end)))
    .orderBy(asc(lessons.startsAt));
}
