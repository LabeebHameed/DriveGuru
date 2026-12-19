"use server";

import { and, desc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { courses, enrollments, lessonNotes, lessons, studentDocuments, users } from "@/db/schema";
import { getSession, requireRole } from "@/server/auth/session";
import { getActiveCourse } from "@/features/student/queries";
import { lessonTime } from "@/features/student/report";
import { assessment, keys, scores, type Scores } from "./model";

export async function driverCard(lessonId?: string) {
  const session = await getSession();
  if (!session || (lessonId !== undefined && !z.uuid().safeParse(lessonId).success)) return null;
  const db = await getDb();
  const instructor = session.role === "instructor";
  const enrollment = session.role === "student" ? await getActiveCourse(session.sub) : null;
  if (!enrollment && !(instructor && lessonId)) return null;
  let enrollmentId = enrollment?.id;
  let editable = false;
  if (lessonId) {
    const [lesson] = await db.select().from(lessons).where(and(eq(lessons.id, lessonId),
      instructor ? eq(lessons.instructorId, session.sub) : eq(lessons.enrollmentId, enrollment!.id)));
    if (!lesson?.enrollmentId || lesson.status === "cancelled") return null;
    enrollmentId = lesson.enrollmentId;
    editable = instructor && lesson.status === "completed";
  }
  if (!enrollmentId) return null;
  const [profile] = await db.select({ studentId: users.id, name: users.name, course: courses.name, total: courses.lessonCount })
    .from(enrollments).innerJoin(users, eq(users.id, enrollments.studentId))
    .innerJoin(courses, eq(courses.id, enrollments.courseId)).where(eq(enrollments.id, enrollmentId));
  if (!profile) return null;
  const [photo] = await db.select({ url: studentDocuments.fileUrl }).from(studentDocuments)
    .where(and(eq(studentDocuments.studentId, profile.studentId), eq(studentDocuments.type, "photo"),
      sql`${studentDocuments.fileUrl} ~* '^data:image/(jpeg|png|webp);base64,'`))
    .orderBy(desc(studentDocuments.uploadedAt)).limit(1);
  const history = await db.select({ id: lessons.id, at: lessons.startsAt, skills: lessonNotes.skills })
    .from(lessons).leftJoin(lessonNotes, eq(lessonNotes.lessonId, lessons.id))
    .where(and(eq(lessons.enrollmentId, enrollmentId), eq(lessons.status, "completed")))
    .orderBy(desc(lessons.startsAt));
  const selected = history.find(row => row.id === lessonId);
  const latest = history.find(row => assessment(row.skills));
  const shown = selected && (!instructor || assessment(selected.skills)) ? selected : latest;
  return { name: profile.name, course: profile.course, total: profile.total,
    serial: enrollmentId.slice(0, 8).toUpperCase(), photo: photo?.url ?? null,
    completed: history.length, editable, current: assessment(selected?.skills ?? null),
    ratings: assessment(shown?.skills ?? null), date: shown ? lessonTime(shown.at) : null,
    sessionDate: selected ? lessonTime(selected.at) : null };
}

export async function saveRatings(id: string, input: Scores) {
  const { sub } = await requireRole("instructor");
  const parsed = scores.safeParse(input);
  if (!z.uuid().safeParse(id).success || !parsed.success) return false;
  const skills = parsed.data;
  const overall = Math.round(keys.reduce((n, key) => n + skills[key], 0) / keys.length);
  const db = await getDb();
  const saved = await db.transaction(async tx => {
    const [lesson] = await tx.select({ id: lessons.id }).from(lessons).where(and(
      eq(lessons.id, id), eq(lessons.instructorId, sub), eq(lessons.status, "completed")
    )).for("update");
    if (!lesson) return false;
    await tx.insert(lessonNotes).values({ lessonId: id, instructorId: sub, skills, overall })
      .onConflictDoUpdate({ target: lessonNotes.lessonId, set: {
        skills: sql`${lessonNotes.skills} || excluded.skills`,
      } });
    return true;
  });
  if (saved) {
    revalidatePath("/student", "layout");
    revalidatePath("/instructor");
  }
  return saved;
}
