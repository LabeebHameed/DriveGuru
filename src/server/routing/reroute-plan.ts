import { haversineKm } from "../geo/haversine";
import { SCHOOL, type LatLng } from "../geo/school";
import { estimateLeg } from "./leg";
import { nearestNeighbour } from "./order";
import { MAX_RIDERS } from "./route";
import { instructorAllowed } from "../scheduling/instructor-rules";
import { withinSchoolHours, withinShift, ymd, type Shift } from "../scheduling/rules";
import { shiftBounds, type RouteShift } from "./shift";

/**
 * Pure planner for "this vehicle stopped running": decides where each of its drive turns goes. No database, no clock, no network.
 * The DB wrapper in `reroute.ts` loads the input, applies the result and sends the notifications.
 */

const school: LatLng = { lat: SCHOOL.lat, lng: SCHOOL.lng };

export type PlanLesson = {
  id: string;
  startsAt: Date;
  durationMinutes: number;
  instructorId: string;
  learnerId?: string | null;
  /** The learner (or trial lead) asked for a woman instructor: only a woman may take this turn over. */
  wantsFemale?: boolean;
  pickup: LatLng | null;
};

/** What the planner needs to know about an instructor who may take a turn over. */
export type PlanInstructor = { female: boolean; shift: Shift | null; /** Inclusive YYYY-MM-DD ranges. */ leave: { from: string; to: string }[] };

/** A route that still has to run (planned, or active when it is not the broken car's). Lessons are the scheduled ones on it. */
export type PlanRoute = {
  id: string;
  vehicleId: string;
  date: string;
  shift: RouteShift;
  status: "planned" | "active";
  /** Who drives it: the instructor on its lessons, else the planned one. */
  instructorId: string | null;
  lessons: PlanLesson[];
};

export type PlanVehicle = { id: string; type: "car" | "two_wheeler"; odometerKm: number; running: boolean; checkedOut: boolean };

/** Every other scheduled lesson in the window: used for instructor, car and learner clashes. */
export type Busy = { lessonId: string; instructorId: string; vehicleId: string | null; learnerId?: string | null; from: Date; to: Date };

export type RerouteInput = {
  vehicleId: string;
  vehicleType: "car" | "two_wheeler";
  from: Date;
  /** Every route that is still to run from `from`, on any car (the broken car's included). */
  routes: PlanRoute[];
  /** The broken scooter's lessons (scooter classes are not on routes). Ignored for a car. */
  scooterLessons?: PlanLesson[];
  vehicles: PlanVehicle[];
  busy: Busy[];
  /** Instructors by id (gender, shift, leave). Without an entry (or the map) an instructor's gender, leave and shift are not checked. */
  instructors?: Record<string, PlanInstructor>;
  /** Cars an instructor usually drives, most used first. */
  usualCars?: Record<string, string[]>;
  /** Minutes to drive between two points (default: the offline estimate). */
  minutes?: (a: LatLng, b: LatLng) => number;
};

export type Move = {
  lessonId: string;
  fromRouteId: string | null;
  /** An existing route, or the key of a route this plan creates. */
  toRouteId?: string;
  toNewRoute?: string;
  vehicleId: string;
  /** Set when the lesson changes instructor (it joined another route). */
  instructorId?: string;
  startsAt: Date;
  /** When the car is expected at the learner's door (null for a scooter class or a stop with no pin). */
  pickupAt: Date | null;
};

export type ReroutePlan = {
  /** Active routes on the broken car: learners on board are handled by the admin. */
  skipped: { routeId: string; reason: "active" }[];
  cancelRoutes: string[];
  newRoutes: { key: string; fromRouteId: string; vehicleId: string; date: string; shift: RouteShift; plannedInstructorId: string | null }[];
  moves: Move[];
  rebook: { lessonId: string; fromRouteId: string | null }[];
};

const MIN = 60_000;
const endOf = (l: Pick<PlanLesson, "startsAt" | "durationMinutes">) => new Date(l.startsAt.getTime() + l.durationMinutes * MIN);
const overlaps = (aFrom: Date, aTo: Date, bFrom: Date, bTo: Date) => aFrom < bTo && bFrom < aTo;
const dayOf = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y!, m! - 1, d!);
};

/**
 * Can this instructor take the turn over: a woman when the learner asked for one, off leave, inside their shift and school hours.
 * Unknown instructors pass unless the learner asked for a woman (then gender must be known).
 */
export function instructorCanTake(instructors: RerouteInput["instructors"], instructorId: string, lesson: Pick<PlanLesson, "wantsFemale">, startsAt: Date, durationMinutes: number): boolean {
  const info = instructors?.[instructorId];
  if (!info) return !lesson.wantsFemale;
  if (!instructorAllowed(lesson.wantsFemale, info.female ? "female" : null)) return false;
  const day = ymd(startsAt);
  if (info.leave.some((l) => l.from <= day && day <= l.to)) return false;
  return withinSchoolHours(startsAt, durationMinutes) && withinShift(info.shift, startsAt, durationMinutes);
}

/** Time the car reaches each stop's door (`stops` in turn order; null for a stop with no pin), and when it is back at the school. */
export function routeTimes(
  stops: Pick<PlanLesson, "startsAt" | "durationMinutes" | "pickup">[],
  minutes: (a: LatLng, b: LatLng) => number,
): { pickupAt: (Date | null)[]; departAt: Date | null; returnAt: Date | null } {
  if (!stops.length) return { pickupAt: [], departAt: null, returnAt: null };
  const order = nearestNeighbour(school, stops.map((s) => s.pickup));
  const located = order.filter((i) => stops[i]!.pickup);
  let at = school;
  const legMin = new Map<number, number>();
  for (const i of located) {
    legMin.set(i, minutes(at, stops[i]!.pickup!));
    at = stops[i]!.pickup!;
  }
  const totalOut = [...legMin.values()].reduce((a, b) => a + b, 0);
  const departAt = new Date(stops[0]!.startsAt.getTime() - totalOut * MIN);
  const pickupAt: (Date | null)[] = stops.map(() => null);
  let t = departAt.getTime();
  for (const i of located) {
    t += legMin.get(i)! * MIN;
    pickupAt[i] = new Date(t);
  }
  // Drops: nearest neighbour from the last turn's pickup point, then back to the school.
  const last = stops.at(-1)!;
  const from = last.pickup ?? school;
  let cur = from;
  let back = 0;
  for (const i of nearestNeighbour(from, stops.map((s) => s.pickup)).filter((i) => stops[i]!.pickup)) {
    back += minutes(cur, stops[i]!.pickup!);
    cur = stops[i]!.pickup!;
  }
  back += minutes(cur, school);
  return { pickupAt, departAt, returnAt: new Date(endOf(last).getTime() + back * MIN) };
}

const nearest = (p: LatLng | null, route: PlanRoute) => {
  const pts = route.lessons.map((l) => l.pickup).filter((x): x is LatLng => x !== null);
  return p && pts.length ? Math.min(...pts.map((q) => haversineKm(p, q))) : Number.POSITIVE_INFINITY;
};

export function planReroute(input: RerouteInput): ReroutePlan {
  const minutes = input.minutes ?? ((a, b) => estimateLeg(a, b).durationMin);
  const plan: ReroutePlan = { skipped: [], cancelRoutes: [], newRoutes: [], moves: [], rebook: [] };
  const byId = new Map(input.vehicles.map((v) => [v.id, v]));

  if (input.vehicleType === "two_wheeler") {
    planScooter(input, plan, byId);
    return plan;
  }

  // Working copy: routes that still run, plus the ones this plan creates.
  const live: PlanRoute[] = input.routes
    .filter((r) => r.vehicleId !== input.vehicleId)
    .map((r) => ({ ...r, lessons: [...r.lessons] }));
  const placedBusy: Busy[] = [];
  const broken = input.routes
    .filter((r) => r.vehicleId === input.vehicleId)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.shift === b.shift ? 0 : a.shift === "morning" ? -1 : 1));

  const clash = (b: Busy, ignore: Set<string>, f: Date, t: Date, who: { instructorId?: string | null; vehicleId?: string; learnerId?: string | null }) =>
    !ignore.has(b.lessonId) &&
    overlaps(b.from, b.to, f, t) &&
    ((who.instructorId && b.instructorId === who.instructorId) || (who.vehicleId && b.vehicleId === who.vehicleId) || (who.learnerId && b.learnerId === who.learnerId));

  for (const route of broken) {
    if (route.status === "active") {
      plan.skipped.push({ routeId: route.id, reason: "active" });
      continue;
    }
    const lessons = [...route.lessons].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
    plan.cancelRoutes.push(route.id);
    if (!lessons.length) continue;
    const moving = new Set(lessons.map((l) => l.id));
    const busy = [...input.busy, ...placedBusy];

    // 1. A spare car takes the whole route.
    const taken = new Set(live.filter((r) => r.date === route.date && r.shift === route.shift).map((r) => r.vehicleId));
    const usual = new Set((route.instructorId ? input.usualCars?.[route.instructorId] : undefined) ?? []);
    const spare = input.vehicles
      .filter(
        (v) =>
          v.type === "car" &&
          v.id !== input.vehicleId &&
          v.running &&
          !v.checkedOut &&
          !taken.has(v.id) &&
          !lessons.some((l) => busy.some((b) => clash(b, moving, l.startsAt, endOf(l), { vehicleId: v.id }))),
      )
      .sort((a, b) => Number(usual.has(b.id)) - Number(usual.has(a.id)) || a.odometerKm - b.odometerKm || a.id.localeCompare(b.id))[0];
    if (spare) {
      const key = `new:${route.id}`;
      const times = routeTimes(lessons, minutes);
      plan.newRoutes.push({ key, fromRouteId: route.id, vehicleId: spare.id, date: route.date, shift: route.shift, plannedInstructorId: route.instructorId });
      lessons.forEach((l, i) => plan.moves.push({ lessonId: l.id, fromRouteId: route.id, toNewRoute: key, vehicleId: spare.id, startsAt: l.startsAt, pickupAt: times.pickupAt[i] ?? null }));
      live.push({ id: key, vehicleId: spare.id, date: route.date, shift: route.shift, status: "planned", instructorId: route.instructorId, lessons });
      continue;
    }

    // 2. Split the learners into other routes with a free seat.
    const bounds = shiftBounds(dayOf(route.date), route.shift);
    for (const l of lessons) {
      const candidates = live
        .filter((r) => r.date === route.date && r.shift === route.shift && r.lessons.length > 0 && r.lessons.length < MAX_RIDERS && byId.get(r.vehicleId)?.running && byId.get(r.vehicleId)?.type === "car")
        .sort((a, b) => nearest(l.pickup, a) - nearest(l.pickup, b) || a.lessons.length - b.lessons.length || a.id.localeCompare(b.id));
      let placed = false;
      for (const target of candidates) {
        const sorted = [...target.lessons].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
        const start = new Date(Math.max(endOf(sorted.at(-1)!).getTime(), input.from.getTime()));
        const turn: PlanLesson = { ...l, startsAt: start, instructorId: target.instructorId ?? l.instructorId };
        const end = endOf(turn);
        // The instructor of that route must be allowed to teach this learner at that time.
        if (!instructorCanTake(input.instructors, turn.instructorId, l, start, l.durationMinutes)) continue;
        const own = new Set([...target.lessons.map((x) => x.id), l.id]);
        const free = !busy.some((b) =>
          clash(b, own, start, end, { instructorId: target.instructorId, vehicleId: target.vehicleId, learnerId: l.learnerId }),
        );
        if (!free) continue;
        const stops = [...sorted, turn];
        const times = routeTimes(stops, minutes);
        if (times.departAt! < bounds.from || times.returnAt! > bounds.to) continue;
        target.lessons.push(turn);
        placedBusy.push({ lessonId: l.id, instructorId: turn.instructorId, vehicleId: target.vehicleId, learnerId: l.learnerId, from: start, to: end });
        plan.moves.push({
          lessonId: l.id,
          fromRouteId: route.id,
          toRouteId: target.id.startsWith("new:") ? undefined : target.id,
          toNewRoute: target.id.startsWith("new:") ? target.id : undefined,
          vehicleId: target.vehicleId,
          instructorId: turn.instructorId,
          startsAt: start,
          pickupAt: times.pickupAt[stops.length - 1] ?? null,
        });
        placed = true;
        break;
      }
      // 3. Nobody can take them.
      if (!placed) plan.rebook.push({ lessonId: l.id, fromRouteId: route.id });
    }
  }
  return plan;
}

/** Scooter classes: the learner comes to the school, so each class just needs a running scooter free at the same time. */
function planScooter(input: RerouteInput, plan: ReroutePlan, byId: Map<string, PlanVehicle>) {
  const added: Busy[] = [];
  const lessons = [...(input.scooterLessons ?? [])].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  for (const l of lessons) {
    const to = endOf(l);
    const spare = [...byId.values()]
      .filter(
        (v) =>
          v.type === "two_wheeler" &&
          v.id !== input.vehicleId &&
          v.running &&
          ![...input.busy, ...added].some((b) => b.lessonId !== l.id && b.vehicleId === v.id && overlaps(b.from, b.to, l.startsAt, to)),
      )
      .sort((a, b) => a.odometerKm - b.odometerKm || a.id.localeCompare(b.id))[0];
    if (!spare) {
      plan.rebook.push({ lessonId: l.id, fromRouteId: null });
      continue;
    }
    added.push({ lessonId: l.id, instructorId: l.instructorId, vehicleId: spare.id, learnerId: l.learnerId, from: l.startsAt, to });
    plan.moves.push({ lessonId: l.id, fromRouteId: null, vehicleId: spare.id, startsAt: l.startsAt, pickupAt: null });
  }
}
