import "server-only";
import { checkIns } from "./check-in";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses, enrollments, lessons, users } from "@/db/schema";
import { lessonsLeft } from "./lessons-left";

/** Everything the student dashboard shows: the active course, lessons left and upcoming lessons. */
export async function getStudentDashboard(studentId: string) {
  const db = await getDb();
  const [enrollment] = await db
    .select({ id: enrollments.id, createdAt: enrollments.createdAt, vehicleType: courses.vehicleType, courseName: courses.name, minutes: courses.lessonMinutes, lessonCount: courses.lessonCount })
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
      instructorId: lessons.instructorId,
    })
    .from(lessons)
    .innerJoin(users, eq(users.id, lessons.instructorId))
    .where(eq(lessons.enrollmentId, enrollment.id))
    .orderBy(asc(lessons.startsAt));

  const completed = mine.filter((l) => l.status === "completed").length;
  const now = new Date();
  const upcoming = mine.filter((l) => l.status === "scheduled" && l.startsAt >= now);

  const request = checkIns.current(studentId);
  const active = mine.find(l => l.id === request?.lesson && l.instructorId === request.instructor && l.status === "scheduled");
  return {
    ...enrollment,
    lessons: mine,
    progress: lessonsLeft(enrollment.lessonCount, completed),
    next: active ?? upcoming[0] ?? null,
    pickup: active ? request?.pickup : undefined,
    upNext: upcoming.filter(l => l.id !== (active ?? upcoming[0])?.id),
  };
}

