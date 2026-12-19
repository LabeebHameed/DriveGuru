import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses, enrollments, lessons, users } from "@/db/schema";
import { lessonsLeft } from "./lessons-left";

/** Everything the student dashboard shows: the active course, lessons left and upcoming lessons. */
export async function getStudentDashboard(studentId: string) {
  const db = await getDb();
  const [enrollment] = await db
    .select({ id: enrollments.id, courseName: courses.name, lessonCount: courses.lessonCount })
    .from(enrollments)
    .innerJoin(courses, eq(courses.id, enrollments.courseId))
    .where(and(eq(enrollments.studentId, studentId), eq(enrollments.status, "active")))
    .limit(1);
  if (!enrollment) return null;

  const mine = await db
    .select({
      id: lessons.id,
      startsAt: lessons.startsAt,
      durationMinutes: lessons.durationMinutes,
      status: lessons.status,
      instructor: users.name,
    })
    .from(lessons)
    .innerJoin(users, eq(users.id, lessons.instructorId))
    .where(eq(lessons.enrollmentId, enrollment.id))
    .orderBy(asc(lessons.startsAt));

  const completed = mine.filter((l) => l.status === "completed").length;
  const now = new Date();
  const upcoming = mine.filter((l) => l.status === "scheduled" && l.startsAt >= now);

  return {
    courseName: enrollment.courseName,
    progress: lessonsLeft(enrollment.lessonCount, completed),
    next: upcoming[0] ?? null,
    upNext: upcoming.slice(1),
  };
}

