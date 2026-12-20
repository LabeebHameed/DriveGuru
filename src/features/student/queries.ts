import "server-only";
import { cache } from "react";
import { schoolDay } from "./report";
import { checkIns } from "./check-in";
import { and, asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses, enrollments, lessons, users, vehicles, pickups, lessonNotes } from "@/db/schema";
import { decideLessonKind } from "@/server/scheduling/lesson-kind";
import { countUsed, lessonsLeft } from "./lessons-left";

export const getActiveCourse = cache(async (studentId: string) => {
  const db = await getDb();
  const [enrollment] = await db
    .select({ id: enrollments.id, createdAt: enrollments.createdAt, vehicleType: courses.vehicleType, courseName: courses.name, minutes: courses.lessonMinutes, lessonCount: courses.lessonCount,
      priceInr: courses.priceInr, extraLessonPriceInr: courses.extraLessonPriceInr, simulatorSessions: courses.simulatorSessions,
      includesPickup: courses.includesPickup, includesTheory: courses.includesTheory, includesLicence: courses.includesLicence, govtFeeInr: courses.govtFeeInr,
      signedAt: enrollments.signedAt, signedName: enrollments.signedName })
    .from(enrollments)
    .innerJoin(courses, eq(courses.id, enrollments.courseId))
    .where(and(eq(enrollments.studentId, studentId), eq(enrollments.status, "active")))
    .limit(1);
  return enrollment;
});

/** Everything the student dashboard shows: the active course, lessons left and upcoming lessons. */
export async function getStudentDashboard(studentId: string) {
  const enrollment = await getActiveCourse(studentId);
  const db = await getDb();
  if (!enrollment) return null;

  const mine = await db
    .select({
      id: lessons.id, vehicleId: lessons.vehicleId, stops: lessons.stops,
      startsAt: lessons.startsAt,
      durationMinutes: lessons.durationMinutes,
      status: lessons.status,
      ratingRevision: sql<string | null>`md5(${lessonNotes.skills}::text)`,
      lateCancel: lessons.lateCancel,
      kind: lessons.kind,
      instructor: users.name,
      instructorId: lessons.instructorId,
    })
    .from(lessons)
    .innerJoin(users, eq(users.id, lessons.instructorId))
    .leftJoin(lessonNotes, eq(lessonNotes.lessonId, lessons.id))
    .where(eq(lessons.enrollmentId, enrollment.id))
    .orderBy(asc(lessons.startsAt));

  const { completed, lateCancelled, noShows, used } = countUsed(mine);
  // What bookLesson counts when it prices the next booking: also scheduled lessons, course/extra kinds only.
  const booked = mine.filter(l => (l.kind === "course" || l.kind === "extra") &&
    (["scheduled", "completed", "no_show"].includes(l.status) || (l.status === "cancelled" && l.lateCancel))).length;
  const nextBooking = decideLessonKind(enrollment, booked);
  const now = new Date();
  const upcoming = mine.filter((l) => l.status === "scheduled" && l.startsAt >= now);

  const [ride] = await db.select({lesson:pickups.lesson, confirmed:pickups.confirmed, driving:pickups.driving,
    finished:pickups.finished, model:vehicles.name, registration:vehicles.regNumber})
    .from(pickups).innerJoin(vehicles,eq(vehicles.id,pickups.vehicle)).where(eq(pickups.student,studentId));
  const request = await checkIns.current(studentId, db);
  const today = mine.filter(l => l.status === "scheduled" && schoolDay(l.startsAt) === schoolDay(now));
  const active = mine.find(l => l.id === ride?.lesson) ?? today.find(l => l.id === request?.lesson) ?? today[0];
  const [vehicle] = active ? await db.select({vehicleId:vehicles.id, model:vehicles.name, registration:vehicles.regNumber, assigned:vehicles.assigned})
    .from(vehicles).where(and(eq(vehicles.instructor,active.instructorId),active.vehicleId ? eq(vehicles.id,active.vehicleId) : undefined,eq(vehicles.status,"available"),
      eq(vehicles.type,enrollment.vehicleType))) : [];
  const pickup = request && active && request.lesson === active.id && request.instructor === active.instructorId &&
    request.pickup.vehicleId === vehicle?.vehicleId && request.pickup.assigned === vehicle.assigned?.toISOString() ? request.pickup : undefined;
  return {
    ...enrollment,
    lessons: mine,
    progress: lessonsLeft(enrollment.lessonCount, completed, used),
    usage: { lateCancelled, noShows },
    /** Price of the next lesson to book: null while it is still part of the course. */
    nextBookingPriceInr: nextBooking.kind === "course" ? null : nextBooking.priceInr,
    next: active ?? upcoming[0] ?? null,
    pickup, vehicle, ride, invitation: request,
    upNext: upcoming.filter(l => l.id !== (active ?? upcoming[0])?.id),
  };
}
