import { haversineKm } from "../geo/haversine";
import type { LatLng } from "../geo/school";
import { CLOSE_HOUR, OPEN_HOUR, istMinuteOfDay, withinShift, type Shift } from "../scheduling/rules";
import { instructorAllowed } from "../scheduling/instructor-rules";
import { gridStarts } from "../scheduling/slot-grid";
import { estimateLeg } from "./leg";
import { MAX_RIDERS } from "./route";
import { routeTimes, type Busy } from "./reroute-plan";
import { shiftBounds, shiftOf, type RouteShift } from "./shift";

/**
 * Pure planner for new bookings: which times can a car lesson with a pickup be booked at, and where does it go.
 * A lesson joins a route (back to back after its last turn) or starts a new route on a spare running car.
 */

export type SlotRoute = {
  id: string;
  vehicleId: string;
  shift: RouteShift;
  status: "planned" | "active";
  /** Who drives it (the instructor on its turns, else the planned one). */
  instructorId: string | null;
  /** The route's live turns (scheduled, not cancelled). */
  lessons: { id: string; startsAt: Date; durationMinutes: number; pickup: LatLng | null }[];
};
export type SlotCar = { id: string; odometerKm: number };
export type SlotInstructor = { id: string; name: string; shift: Shift | null; onLeave: boolean; female?: boolean };

export type RouteSlot = {
  startsAt: Date;
  durationMinutes: number;
  shift: RouteShift;
  vehicleId: string;
  /** The route it joins, or null for a new route on `vehicleId`. */
  routeId: string | null;
  instructorId: string;
  instructorName: string;
  /** Learners already on the route (0 for a new route). */
  ridersBefore: number;
  /** Straight-line km from the learner's pickup to the nearest pickup on the route. */
  distanceKm: number | null;
};

export type RouteSlotsInput = {
  /** Local midnight of the day. */
  day: Date;
  durationMinutes: number;
  pickup: LatLng | null;
  /** Routes of the day on running cars of type car. */
  routes: SlotRoute[];
  /** Running cars of type car (those with no route in a shift are that shift's spares). */
  cars: SlotCar[];
  instructors: SlotInstructor[];
  /** Every other scheduled or completed lesson that day (the lesson being moved is left out by the caller). */
  busy: Busy[];
  learnerId?: string | null;
  /** The instructor the booking asks for (the learner's own or the admin's choice). */
  preferredInstructorId?: string | null;
  /** The learner asked for a woman instructor: only women are offered (and only a woman may drive a route they join). */
  wantsFemale?: boolean;
  /** A vehicle the admin picked: only that car's route (or a new route on it) is offered. */
  vehicleId?: string | null;
  /** Hide times before this moment. */
  notBefore?: Date;
  minutes?: (a: LatLng, b: LatLng) => number;
};

const MIN = 60_000;
const endOf = (s: Date, m: number) => new Date(s.getTime() + m * MIN);
const overlap = (aF: Date, aT: Date, bF: Date, bT: Date) => aF < bT && bF < aT;

/** Offered start times: the next back-to-back turn of every route with a free seat, plus the grid times a spare car could start a new route. */
export function routeSlots(input: RouteSlotsInput): RouteSlot[] {
  const minutes = input.minutes ?? ((a, b) => estimateLeg(a, b).durationMin);
  const dur = input.durationMinutes;
  const name = new Map(input.instructors.map((i) => [i.id, i]));
  const out: RouteSlot[] = [];

  const freeFor = (instructorId: string, from: Date, to: Date, own: Set<string>, vehicleId: string) => {
    const i = name.get(instructorId);
    if (!i || i.onLeave || !withinShift(i.shift, from, dur)) return false;
    if (!instructorAllowed(input.wantsFemale, i.female ? "female" : null)) return false;
    return !input.busy.some(
      (b) => !own.has(b.lessonId) && overlap(b.from, b.to, from, to) && (b.instructorId === instructorId || b.vehicleId === vehicleId || (input.learnerId && b.learnerId === input.learnerId)),
    );
  };

  // Join a route: right after its last turn.
  for (const r of input.routes) {
    if (input.vehicleId && r.vehicleId !== input.vehicleId) continue;
    if (!r.lessons.length || r.lessons.length >= MAX_RIDERS) continue;
    const sorted = [...r.lessons].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
    const last = sorted.at(-1)!;
    const startsAt = endOf(last.startsAt, last.durationMinutes);
    if (input.notBefore && startsAt < input.notBefore) continue;
    if (shiftOf(startsAt) !== r.shift) continue;
    const to = endOf(startsAt, dur);
    const stops = [...sorted, { startsAt, durationMinutes: dur, pickup: input.pickup }];
    const times = routeTimes(stops, minutes);
    const bounds = shiftBounds(startsAt, r.shift);
    if (times.departAt! < bounds.from || times.returnAt! > bounds.to) continue;
    const own = new Set(r.lessons.map((l) => l.id));
    const who = [r.instructorId, input.preferredInstructorId].find((id): id is string => !!id && freeFor(id, startsAt, to, own, r.vehicleId));
    if (!who) continue;
    const pts = r.lessons.map((l) => l.pickup).filter((p): p is LatLng => p !== null);
    out.push({
      startsAt,
      durationMinutes: dur,
      shift: r.shift,
      vehicleId: r.vehicleId,
      routeId: r.id,
      instructorId: who,
      instructorName: name.get(who)!.name,
      ridersBefore: r.lessons.length,
      distanceKm: input.pickup && pts.length ? Math.min(...pts.map((p) => haversineKm(input.pickup!, p))) : null,
    });
  }

  // Start a new route on a spare car.
  for (const shift of ["morning", "evening"] as const) {
    const taken = new Set(input.routes.filter((r) => r.shift === shift).map((r) => r.vehicleId));
    const spares = input.cars
      .filter((c) => !taken.has(c.id) && (!input.vehicleId || c.id === input.vehicleId))
      .sort((a, b) => a.odometerKm - b.odometerKm || a.id.localeCompare(b.id));
    if (!spares.length) continue;
    const bounds = shiftBounds(input.day, shift);
    for (const startsAt of gridStarts(input.day, dur)) {
      if (input.notBefore && startsAt < input.notBefore) continue;
      const to = endOf(startsAt, dur);
      if (startsAt < bounds.from || to > bounds.to || istMinuteOfDay(startsAt) < OPEN_HOUR * 60 || istMinuteOfDay(to) > CLOSE_HOUR * 60) continue;
      const car = spares.find((c) => !input.busy.some((b) => b.vehicleId === c.id && overlap(b.from, b.to, startsAt, to)));
      if (!car) continue;
      const times = input.pickup ? routeTimes([{ startsAt, durationMinutes: dur, pickup: input.pickup }], minutes) : null;
      if (times && (times.departAt! < bounds.from || times.returnAt! > bounds.to)) continue;
      for (const i of [...input.instructors].sort((a, b) => Number(b.id === input.preferredInstructorId) - Number(a.id === input.preferredInstructorId) || a.name.localeCompare(b.name))) {
        if (!freeFor(i.id, startsAt, to, new Set(), car.id)) continue;
        out.push({ startsAt, durationMinutes: dur, shift, vehicleId: car.id, routeId: null, instructorId: i.id, instructorName: i.name, ridersBefore: 0, distanceKm: null });
      }
    }
  }
  return out.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime() || Number(a.routeId === null) - Number(b.routeId === null) || (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9));
}

export type Placement = { ok: true; slot: RouteSlot } | { ok: false; next: RouteSlot[] };

/**
 * Where a lesson booked for `startsAt` goes: the route whose next turn is exactly that time (nearest pickups first when
 * several fit), else a new route on a spare car. Nothing fits: the next times that do (one per start time, up to `limit`).
 */
export function placeOnRoute(input: RouteSlotsInput & { startsAt: Date; instructorId?: string | null; limit?: number }): Placement {
  const slots = routeSlots({ ...input, preferredInstructorId: input.instructorId ?? input.preferredInstructorId });
  const here = slots.filter((s) => s.startsAt.getTime() === input.startsAt.getTime());
  // An explicit instructor must be the one who drives a new route.
  const fits = here.filter((s) => s.routeId !== null || !input.instructorId || s.instructorId === input.instructorId);
  const best = fits.sort((a, b) => Number(a.routeId === null) - Number(b.routeId === null) || (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9) || a.ridersBefore - b.ridersBefore)[0];
  if (best) return { ok: true, slot: best };
  const seen = new Set<number>();
  const next = slots
    .filter((s) => s.startsAt > input.startsAt && (s.routeId !== null || !input.instructorId || s.instructorId === input.instructorId))
    .filter((s) => (seen.has(s.startsAt.getTime()) ? false : (seen.add(s.startsAt.getTime()), true)))
    .slice(0, input.limit ?? 5);
  return { ok: false, next };
}
