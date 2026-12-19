import "server-only";
import { and, eq, gte, inArray, lt, ne, or } from "drizzle-orm";
import { getDb } from "@/db/client";
import { instructorLeave, lessons, users, vehicles } from "@/db/schema";
import { isRunning } from "@/server/routing/running";
import { overlaps, withinSchoolHours, withinShift, ymd, type Shift } from "./rules";

export type SlotCheck = {
  startsAt: Date;
  durationMinutes: number;
  instructorId: string;
  vehicleId?: string | null;
  /** Ignore this lesson (when moving an existing one). */
  excludeLessonId?: string;
};

export type Conflict =
  | { kind: "outside_hours" }
  | { kind: "outside_shift" }
  | { kind: "instructor_on_leave" }
  | { kind: "instructor_busy"; lessonId: string }
  | { kind: "vehicle_busy"; lessonId: string }
  | { kind: "vehicle_unavailable" };

export const conflictMessage: Record<Conflict["kind"], string> = {
  outside_hours: "Lessons run between 6 AM and 8 PM.",
  outside_shift: "Outside the instructor's shift.",
  instructor_on_leave: "The instructor is on leave that day.",
  instructor_busy: "The instructor already has a lesson then.",
  vehicle_busy: "That vehicle is already booked then.",
  vehicle_unavailable: "That vehicle is in service or broken down.",
};

/**
 * Every reason a lesson cannot go in this slot. Empty = bookable.
 * The rule "two lessons never share an instructor or a vehicle at the same time" lives here;
 * every write path (admin, student, instructor, breakdown reassign) must call it.
 */
export async function findConflicts(slot: SlotCheck): Promise<Conflict[]> {
  const db = await getDb();
  const out: Conflict[] = [];
  const { startsAt, durationMinutes } = slot;
  if (!withinSchoolHours(startsAt, durationMinutes)) out.push({ kind: "outside_hours" });

  const [instructor] = await db.select({ shift: users.shift }).from(users).where(eq(users.id, slot.instructorId));
  if (instructor && !withinShift(instructor.shift as Shift | null, startsAt, durationMinutes)) out.push({ kind: "outside_shift" });

  const day = ymd(startsAt);
  const leave = await db
    .select({ id: instructorLeave.id })
    .from(instructorLeave)
    .where(and(eq(instructorLeave.instructorId, slot.instructorId), lt(instructorLeave.fromDate, `${day}~`), gte(instructorLeave.toDate, day)));
  if (leave.length) out.push({ kind: "instructor_on_leave" });

  if (slot.vehicleId) {
    const [v] = await db.select().from(vehicles).where(eq(vehicles.id, slot.vehicleId));
    // Not running on that day: unavailable status or insurance / PUC / fitness expired.
    if (v && !isRunning(v, day)) out.push({ kind: "vehicle_unavailable" });
  }

  // Candidates on the same day that share the instructor or vehicle.
  const dayStart = new Date(startsAt);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(dayStart);
  dayEnd.setDate(dayEnd.getDate() + 1);
  const who = slot.vehicleId
    ? or(eq(lessons.instructorId, slot.instructorId), eq(lessons.vehicleId, slot.vehicleId))
    : eq(lessons.instructorId, slot.instructorId);
  const sameDay = await db
    .select({ id: lessons.id, instructorId: lessons.instructorId, vehicleId: lessons.vehicleId, startsAt: lessons.startsAt, durationMinutes: lessons.durationMinutes })
    .from(lessons)
    .where(
      and(
        inArray(lessons.status, ["scheduled", "completed"]),
        gte(lessons.startsAt, dayStart),
        lt(lessons.startsAt, dayEnd),
        who,
        slot.excludeLessonId ? ne(lessons.id, slot.excludeLessonId) : undefined,
      ),
    );
  for (const l of sameDay) {
    if (!overlaps(startsAt, durationMinutes, l.startsAt, l.durationMinutes)) continue;
    if (l.instructorId === slot.instructorId) out.push({ kind: "instructor_busy", lessonId: l.id });
    if (slot.vehicleId && l.vehicleId === slot.vehicleId) out.push({ kind: "vehicle_busy", lessonId: l.id });
  }
  return out;
}
