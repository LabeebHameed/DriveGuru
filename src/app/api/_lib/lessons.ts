import "server-only";
import { asc, eq, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db/client";
import { enrollments, lessonNotes, lessons, users, vehicles } from "@/db/schema";
import { endOf } from "@/server/scheduling/rules";

/** The lesson shape every client sees. */
export async function queryLessons(where: SQL | undefined) {
  const db = await getDb();
  const student = alias(users, "student");
  const instructor = alias(users, "instructor");
  const rows = await db
    .select({
      lesson: lessons,
      student: { id: student.id, name: student.name, phone: student.phone },
      instructor: { id: instructor.id, name: instructor.name, phone: instructor.phone },
      vehicle: { id: vehicles.id, name: vehicles.name, regNumber: vehicles.regNumber },
      note: { overall: lessonNotes.overall, skills: lessonNotes.skills, remarks: lessonNotes.remarks },
    })
    .from(lessons)
    .leftJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .leftJoin(student, eq(student.id, enrollments.studentId))
    .innerJoin(instructor, eq(instructor.id, lessons.instructorId))
    .leftJoin(vehicles, eq(vehicles.id, lessons.vehicleId))
    .leftJoin(lessonNotes, eq(lessonNotes.lessonId, lessons.id))
    .where(where)
    .orderBy(asc(lessons.startsAt));

  return rows.map(({ lesson: l, student: s, instructor: i, vehicle: v, note: n }) => ({
    id: l.id,
    enrollmentId: l.enrollmentId,
    startsAt: l.startsAt,
    endsAt: endOf(l.startsAt, l.durationMinutes),
    durationMinutes: l.durationMinutes,
    kind: l.kind,
    status: l.status,
    lateCancel: l.lateCancel,
    pickupAddress: l.pickupAddress,
    pickup: l.pickupLat != null && l.pickupLng != null ? { lat: l.pickupLat, lng: l.pickupLng } : null,
    stopStatus: l.stopStatus,
    boardedAt: l.boardedAt,
    driveStartedAt: l.driveStartedAt,
    driveEndedAt: l.driveEndedAt,
    droppedAt: l.droppedAt,
    priceInr: l.priceInr,
    student: s?.id ? s : null,
    instructor: i,
    vehicle: v?.id ? v : null,
    note: n?.overall != null ? n : null,
  }));
}

export type LessonDto = Awaited<ReturnType<typeof queryLessons>>[number];

/** Who a lesson belongs to, for ownership checks. */
export async function lessonOwner(lessonId: string) {
  const db = await getDb();
  const [row] = await db
    .select({ id: lessons.id, instructorId: lessons.instructorId, studentId: enrollments.studentId, status: lessons.status })
    .from(lessons)
    .leftJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .where(eq(lessons.id, lessonId));
  return row ?? null;
}
