import "server-only";
import { and, eq, gte, inArray, lt, lte } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses, enrollments, instructorLeave, lessons, users, vehicles } from "@/db/schema";
import { routeAwareSlots } from "@/server/routing/place-lesson";
import { lessonMinutesFor, ymd, type Shift } from "./rules";
import { computeFreeSlots, parseYmd, type FreeSlot } from "./slot-grid";

export type { FreeSlot } from "./slot-grid";

export type FreeSlotsQuery = {
  /** YYYY-MM-DD (local) or a Date on that day. */
  date: string | Date;
  vehicleType: "car" | "two_wheeler";
  enrollmentId?: string;
  wantsFemaleInstructor?: boolean;
};

/**
 * Bookable start times on a day, 06:00-20:00 on a 15 minute grid.
 * With an enrollment, lesson length and preferences come from it and its own instructor / vehicle sort first.
 */
export async function freeSlots(q: FreeSlotsQuery): Promise<FreeSlot[]> {
  const day = typeof q.date === "string" ? parseYmd(q.date) : new Date(q.date.getFullYear(), q.date.getMonth(), q.date.getDate());
  if (!day) return [];
  const db = await getDb();

  let vehicleType = q.vehicleType;
  let durationMinutes = lessonMinutesFor(vehicleType);
  let wantsFemale = q.wantsFemaleInstructor ?? false;
  let preferredInstructorId: string | null = null;
  let preferredVehicleId: string | null = null;
  let learner: { id: string; pickup: { lat: number; lng: number } | null; hasPickup: boolean } | null = null;
  if (q.enrollmentId) {
    const [e] = await db
      .select({ enrollment: enrollments, course: courses })
      .from(enrollments)
      .innerJoin(courses, eq(courses.id, enrollments.courseId))
      .where(eq(enrollments.id, q.enrollmentId));
    if (!e) return [];
    vehicleType = e.course.vehicleType;
    durationMinutes = e.course.lessonMinutes;
    wantsFemale = q.wantsFemaleInstructor ?? e.enrollment.wantsFemaleInstructor;
    preferredInstructorId = e.enrollment.instructorId;
    preferredVehicleId = e.enrollment.vehicleId;
    const { pickupLat, pickupLng, pickupAddress } = e.enrollment;
    learner = {
      id: e.enrollment.studentId,
      pickup: pickupLat != null && pickupLng != null ? { lat: pickupLat, lng: pickupLng } : null,
      hasPickup: pickupLat != null || (pickupAddress ?? "").trim() !== "",
    };
  }

  // A car lesson with a pickup can only start where a route can take it: the next turn of a route, or a new route on a spare car.
  if (vehicleType === "car" && (!learner || learner.hasPickup)) {
    const slots = await routeAwareSlots({
      day,
      durationMinutes,
      pickup: learner?.pickup ?? null,
      learnerId: learner?.id,
      preferredInstructorId,
    });
    const female = wantsFemale
      ? new Set((await db.select({ id: users.id }).from(users).where(and(eq(users.role, "instructor"), eq(users.gender, "female")))).map((u) => u.id))
      : null;
    return slots
      .filter((s) => !female || female.has(s.instructorId))
      .map((s) => ({
        startsAt: s.startsAt,
        durationMinutes: s.durationMinutes,
        instructorId: s.instructorId,
        instructorName: s.instructorName,
        vehicleId: s.vehicleId,
        ...(s.routeId ? { route: { id: s.routeId, car: s.carName, ridersBefore: s.ridersBefore } } : { newRoute: true as const }),
        label: s.label,
      }));
  }

  const dayEnd = new Date(day);
  dayEnd.setDate(dayEnd.getDate() + 1);
  const dayKey = ymd(day);

  const [instructorRows, leaveRows, vehicleRows, busy] = await Promise.all([
    db
      .select({ id: users.id, name: users.name, shift: users.shift, gender: users.gender })
      .from(users)
      .where(and(eq(users.role, "instructor"), eq(users.active, true))),
    db
      .select({ instructorId: instructorLeave.instructorId })
      .from(instructorLeave)
      .where(and(lte(instructorLeave.fromDate, dayKey), gte(instructorLeave.toDate, dayKey))),
    db.select({ id: vehicles.id }).from(vehicles).where(and(eq(vehicles.type, vehicleType), eq(vehicles.status, "available"))),
    db
      .select({ instructorId: lessons.instructorId, vehicleId: lessons.vehicleId, startsAt: lessons.startsAt, durationMinutes: lessons.durationMinutes })
      .from(lessons)
      .where(and(inArray(lessons.status, ["scheduled", "completed"]), gte(lessons.startsAt, day), lt(lessons.startsAt, dayEnd))),
  ]);

  const onLeave = new Set(leaveRows.map((l) => l.instructorId));
  const instructors = instructorRows
    .filter((i) => !wantsFemale || i.gender === "female")
    .map((i) => ({ id: i.id, name: i.name, shift: i.shift as Shift | null, onLeave: onLeave.has(i.id) }));

  return computeFreeSlots({
    day,
    durationMinutes,
    instructors,
    vehicles: vehicleRows,
    busy,
    preferredInstructorId,
    preferredVehicleId,
    notBefore: new Date(),
  });
}
