import "server-only";
import { and, asc, eq, gte, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses, enrollments, lessons, users } from "@/db/schema";
import { matchesLearner } from "./notes";

/** Active learners matching a name or phone search, A to Z. Any instructor may look up any learner. */
export async function searchLearners(q: string) {
  const db = await getDb();
  const rows = await db
    .select({ id: users.id, name: users.name, phone: users.phone, course: courses.name, vehicleType: courses.vehicleType })
    .from(users)
    .leftJoin(enrollments, and(eq(enrollments.studentId, users.id), eq(enrollments.status, "active")))
    .leftJoin(courses, eq(courses.id, enrollments.courseId))
    .where(and(eq(users.role, "student"), eq(users.active, true)))
    .orderBy(asc(users.name));
  const seen = new Set<string>();
  return rows.filter((r) => matchesLearner(q, r.name, r.phone) && !seen.has(r.id) && seen.add(r.id)).slice(0, 50);
}

/** A learner's contact details and lessons (upcoming and past) for the read-only learner page. */
export async function getLearnerPage(studentId: string, now: Date) {
  const db = await getDb();
  const [student] = await db
    .select({ id: users.id, name: users.name, phone: users.phone })
    .from(users)
    .where(and(eq(users.id, studentId), eq(users.role, "student")));
  if (!student) return null;
  const ids = (await db.select({ id: enrollments.id }).from(enrollments).where(eq(enrollments.studentId, studentId))).map((e) => e.id);
  const upcoming = ids.length
    ? await db
        .select({ id: lessons.id, startsAt: lessons.startsAt, durationMinutes: lessons.durationMinutes, instructor: users.name })
        .from(lessons)
        .innerJoin(users, eq(users.id, lessons.instructorId))
        .where(and(inArray(lessons.enrollmentId, ids), eq(lessons.status, "scheduled"), gte(lessons.startsAt, now)))
        .orderBy(asc(lessons.startsAt))
        .limit(5)
    : [];
  return { student, upcoming };
}
