import "server-only";
import { ymd } from "@/server/scheduling/rules";
import { and, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db/client";
import { enrollments, instructorLeave, leads, lessons, studentDocuments, users, vehicles } from "@/db/schema";
import { hoursFromMinutes, leaveRange, monthBounds, weekBounds } from "./logic";

export async function listInstructors() {
  const db = await getDb();
  const rows = await db.select().from(users).where(eq(users.role, "instructor")).orderBy(asc(users.name));
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const now = new Date();
  const week = weekBounds(now);
  const month = monthBounds(now);
  const [weekLessons, monthLessons] = await Promise.all([
    db
      .select({ instructorId: lessons.instructorId })
      .from(lessons)
      .where(and(inArray(lessons.instructorId, ids), inArray(lessons.status, ["scheduled", "completed"]), gte(lessons.startsAt, week.start), lt(lessons.startsAt, week.end))),
    db
      .select({ instructorId: lessons.instructorId, minutes: lessons.durationMinutes })
      .from(lessons)
      .where(and(inArray(lessons.instructorId, ids), eq(lessons.status, "completed"), gte(lessons.startsAt, month.start), lt(lessons.startsAt, month.end))),
  ]);
  return rows.map((u) => ({
    instructor: u,
    lessonsThisWeek: weekLessons.filter((l) => l.instructorId === u.id).length,
    hoursThisMonth: hoursFromMinutes(monthLessons.filter((l) => l.instructorId === u.id).reduce((s, l) => s + l.minutes, 0)),
  }));
}

export async function getInstructor(id: string) {
  const db = await getDb();
  const [row] = await db.select().from(users).where(and(eq(users.id, id), eq(users.role, "instructor")));
  return row ?? null;
}

/** Leave that has not ended yet, with how many scheduled lessons fall inside each range. */
export async function upcomingLeave(today: string, instructorId?: string) {
  const db = await getDb();
  const rows = await db
    .select({ leave: instructorLeave, instructorName: users.name })
    .from(instructorLeave)
    .innerJoin(users, eq(instructorLeave.instructorId, users.id))
    .where(and(gte(instructorLeave.toDate, today), instructorId ? eq(instructorLeave.instructorId, instructorId) : undefined))
    .orderBy(asc(instructorLeave.fromDate));
  return Promise.all(rows.map(async (r) => ({ ...r, ...await leaveConflicts(r.leave.instructorId, r.leave.fromDate, r.leave.toDate) })));
}

export async function leaveConflicts(instructorId: string, fromDate: string, toDate: string) {
  const db = await getDb();
  const { start, end } = leaveRange(fromDate, toDate);
  const rows = await db
    .select({ id: lessons.id, at: lessons.startsAt })
    .from(lessons)
    .where(and(eq(lessons.instructorId, instructorId), eq(lessons.status, "scheduled"), gte(lessons.startsAt, start), lt(lessons.startsAt, end)))
    .orderBy(asc(lessons.startsAt));
  const first = rows[0];
  return {
    affectedLessons: rows.length,
    conflictHref: first ? `/admin/schedule?date=${ymd(first.at)}&resource=${instructorId}&lesson=${first.id}` : null,
  };
}

/** An instructor's next scheduled lessons and their most recent past ones, with who and what they were in. */
export async function getInstructorLessons(instructorId: string, now = new Date(), limit = 10) {
  const db = await getDb();
  const learner = alias(users, "learner");
  const base = () =>
    db
      .select({
        id: lessons.id,
        startsAt: lessons.startsAt,
        durationMinutes: lessons.durationMinutes,
        kind: lessons.kind,
        status: lessons.status,
        studentId: enrollments.studentId,
        learnerName: learner.name,
        leadName: leads.name,
        vehicleName: vehicles.name,
      })
      .from(lessons)
      .leftJoin(enrollments, eq(lessons.enrollmentId, enrollments.id))
      .leftJoin(learner, eq(enrollments.studentId, learner.id))
      .leftJoin(leads, eq(lessons.leadId, leads.id))
      .leftJoin(vehicles, eq(lessons.vehicleId, vehicles.id));
  const [upcoming, recent] = await Promise.all([
    base().where(and(eq(lessons.instructorId, instructorId), eq(lessons.status, "scheduled"), gte(lessons.startsAt, now))).orderBy(asc(lessons.startsAt)).limit(limit),
    base().where(and(eq(lessons.instructorId, instructorId), lt(lessons.startsAt, now))).orderBy(desc(lessons.startsAt)).limit(limit),
  ]);
  const shape = (r: (typeof upcoming)[number]) => ({ ...r, who: r.learnerName ?? r.leadName ?? "Trial" });
  return { upcoming: upcoming.map(shape), recent: recent.map(shape) };
}

/** The instructor's latest photo, if one was uploaded. */
export async function getInstructorPhoto(instructorId: string) {
  const db = await getDb();
  const [row] = await db
    .select({ id: studentDocuments.id })
    .from(studentDocuments)
    .where(and(eq(studentDocuments.studentId, instructorId), eq(studentDocuments.type, "photo"), sql`${studentDocuments.fileUrl} like 'data:image/%'`))
    .orderBy(desc(studentDocuments.uploadedAt))
    .limit(1);
  return row ?? null;
}
