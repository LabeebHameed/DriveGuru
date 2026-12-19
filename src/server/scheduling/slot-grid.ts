/** Pure slot-grid logic for finding free lesson times (no DB). */
import { CLOSE_HOUR, IST_OFFSET_MIN, OPEN_HOUR, istAt, overlaps, withinShift, type Shift } from "./rules";

export const GRID_STEP_MINUTES = 15;

export type SlotInstructor = { id: string; name: string; shift: Shift | null; onLeave: boolean };
export type SlotVehicle = { id: string };
export type BusyLesson = { instructorId: string; vehicleId: string | null; startsAt: Date; durationMinutes: number };
export type FreeSlot = {
  startsAt: Date;
  durationMinutes: number;
  instructorId: string;
  instructorName: string;
  vehicleId: string;
  /** Car lessons only: the route this time joins ("joins route of N"), or `newRoute` for the first turn of a new route. */
  route?: { id: string; car: string; ridersBefore: number };
  newRoute?: true;
  /** Car lessons only: the car and what the time does, ready to show ("Car 2 · joins route of 3"). */
  label?: string;
};

/** "2026-12-21" -> IST midnight of that day, or null when malformed / not a real date. */
export function parseYmd(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(y!, mo! - 1, d!));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo! - 1 || check.getUTCDate() !== d) return null;
  return new Date(check.getTime() - IST_OFFSET_MIN * 60_000);
}

/** Every start time on the 15-minute grid where a lesson of this length still ends by closing time. */
export function gridStarts(day: Date, durationMinutes: number): Date[] {
  const out: Date[] = [];
  for (let m = OPEN_HOUR * 60; m + durationMinutes <= CLOSE_HOUR * 60; m += GRID_STEP_MINUTES) {
    out.push(istAt(day, Math.floor(m / 60), m % 60));
  }
  return out;
}

export type FreeSlotInput = {
  day: Date;
  durationMinutes: number;
  instructors: SlotInstructor[];
  vehicles: SlotVehicle[];
  /** Existing lessons that block an instructor or vehicle (scheduled or completed, that day). */
  busy: BusyLesson[];
  preferredInstructorId?: string | null;
  preferredVehicleId?: string | null;
  /** Hide slots that start before this moment (usually "now"). */
  notBefore?: Date;
};

/**
 * One entry per (start time, free instructor), each with the first free vehicle.
 * The preferred instructor / vehicle sort first so they win ties.
 */
export function computeFreeSlots(input: FreeSlotInput): FreeSlot[] {
  const { durationMinutes, busy } = input;
  const instructors = [...input.instructors].sort(
    (a, b) => Number(b.id === input.preferredInstructorId) - Number(a.id === input.preferredInstructorId) || a.name.localeCompare(b.name),
  );
  const vehicles = [...input.vehicles].sort((a, b) => Number(b.id === input.preferredVehicleId) - Number(a.id === input.preferredVehicleId));

  const out: FreeSlot[] = [];
  for (const startsAt of gridStarts(input.day, durationMinutes)) {
    if (input.notBefore && startsAt < input.notBefore) continue;
    const clash = (l: BusyLesson) => overlaps(startsAt, durationMinutes, l.startsAt, l.durationMinutes);
    const freeVehicle = vehicles.find((v) => !busy.some((l) => l.vehicleId === v.id && clash(l)));
    if (!freeVehicle) continue;
    for (const i of instructors) {
      if (i.onLeave || !withinShift(i.shift, startsAt, durationMinutes)) continue;
      if (busy.some((l) => l.instructorId === i.id && clash(l))) continue;
      out.push({ startsAt, durationMinutes, instructorId: i.id, instructorName: i.name, vehicleId: freeVehicle.id });
    }
  }
  return out;
}
