import type { LatLng } from "../geo/school";
import { ymd } from "../scheduling/rules";
import { shiftOf, type RouteShift } from "./shift";

export type StopStatus = "pending" | "en_route" | "boarded" | "driving" | "driven" | "done" | "skipped";

/** What the router needs to know about a lesson. */
export type RouteLesson = {
  id: string;
  instructorId: string;
  vehicleId: string | null;
  /** The route (car + date + shift) the lesson is on. */
  routeId?: string | null;
  kind: string;
  status: string;
  startsAt: Date;
  durationMinutes: number;
  pickupAddress?: string | null;
  pickupLat: number | null;
  pickupLng: number | null;
  routeOrder: number | null;
  stopStatus: StopStatus;
  /** The learner's turn at the wheel (actual drive minutes = end - start). */
  driveStartedAt?: Date | null;
  driveEndedAt?: Date | null;
  /** Vehicle type of the lesson's car and of the learner's course; either one being a two-wheeler keeps the lesson off routes. */
  vehicleType?: "car" | "two_wheeler" | null;
  courseVehicleType?: "car" | "two_wheeler" | null;
};

/** A lesson is a stop when the learner is picked up: it has a pin or at least an address. Learners who come to the school are not on a route. */
export const hasPickup = (l: Pick<RouteLesson, "pickupLat" | "pickupLng" | "pickupAddress">) =>
  l.pickupLat != null || (l.pickupAddress ?? "").trim() !== "";

/** A route carries at least this many learners; fewer raises an `under_filled` warning. */
export const MIN_STOPS = 3;
/** Instructor plus four seats: more riders than this is `over_capacity`. */
export const MAX_RIDERS = 4;

/** Whole minutes the learner actually drove, or null until the turn has ended. */
export const actualDriveMinutes = (l: Pick<RouteLesson, "driveStartedAt" | "driveEndedAt">): number | null =>
  l.driveStartedAt && l.driveEndedAt ? Math.max(0, Math.round((l.driveEndedAt.getTime() - l.driveStartedAt.getTime()) / 60_000)) : null;

/** A scooter carries no passengers, so two-wheeler lessons never form routes. */
export const isTwoWheeler = (l: Pick<RouteLesson, "vehicleType" | "courseVehicleType">) => l.vehicleType === "two_wheeler" || l.courseVehicleType === "two_wheeler";

/** Lessons that happen away from the car: no pickup, no stop. */
export const NON_ROAD_KINDS = ["simulator", "theory"];

export const pickupOf = (l: Pick<RouteLesson, "pickupLat" | "pickupLng">): LatLng | null =>
  l.pickupLat != null && l.pickupLng != null ? { lat: l.pickupLat, lng: l.pickupLng } : null;

export const endsAtOf = (l: Pick<RouteLesson, "startsAt" | "durationMinutes">) => new Date(l.startsAt.getTime() + l.durationMinutes * 60_000);

/**
 * The stops of one route (by car's `routeId`, or by instructor) for one date and shift: road lessons that are not cancelled,
 * in `route_order` when the admin set one, otherwise in start-time order (the turns at the wheel run back to back in that order).
 *
 * Deviation from "with a pickup point": a lesson with a pickup address but no map pin is kept (as a stop with
 * no pin) so `routeWarnings` can flag it with `no_pickup_point` instead of silently dropping it. Lessons with
 * neither an address nor a pin (the learner comes to the school) are not stops.
 */
export function buildRoute<L extends RouteLesson>(lessons: L[], opts: { instructorId?: string; routeId?: string; date: string; shift: RouteShift }): L[] {
  const mine = lessons.filter(
    (l) =>
      (opts.instructorId === undefined || l.instructorId === opts.instructorId) &&
      (opts.routeId === undefined || l.routeId === opts.routeId) &&
      !NON_ROAD_KINDS.includes(l.kind) &&
      hasPickup(l) &&
      !isTwoWheeler(l) &&
      l.status !== "cancelled" &&
      ymd(l.startsAt) === opts.date &&
      shiftOf(l.startsAt) === opts.shift,
  );
  const ordered = mine.some((l) => l.routeOrder != null);
  return mine.sort((a, b) => {
    if (ordered) {
      const byOrder = (a.routeOrder ?? Number.POSITIVE_INFINITY) - (b.routeOrder ?? Number.POSITIVE_INFINITY);
      if (byOrder !== 0 && !Number.isNaN(byOrder)) return byOrder;
    }
    return a.startsAt.getTime() - b.startsAt.getTime();
  });
}
