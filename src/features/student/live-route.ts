import "server-only";
import { haversineKm } from "@/server/geo/haversine";
import { loadRoutes } from "@/server/routing/routes";
import { cutAt, lengthKm, splitPath, type Point } from "./split-path";
import { schoolDay } from "./report";

const clock = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });

/** The learner's car and road line for today's lesson, ready to hand to a client map. Only plain values. */
export type LiveRoute = {
  estimated: boolean;
  stale: boolean;
  carName: string;
  carReg: string;
  instructor: string | null;
  car: { lat: number; lng: number; recordedAt: string; heading: number | null } | null;
  /** Road driven so far (solid) and still to drive (dashed), as [lng, lat]. */
  behind: Point[];
  ahead: Point[];
  /** Share of the drawn road already driven (to the learner's door until they board), 0 to 1; null without a fix. */
  progress: number | null;
  pickup: Point | null;
  stopStatus: string;
  /** Straight-line km from the car to the pickup while the learner waits. */
  distanceKm: number | null;
  arrivesAt: string | null;
  minutes: number | null;
};

/**
 * Where the learner's car is on today's route. Null when the lesson is not today, is not on a route yet, or the
 * routing layer fails (the page then shows the learner's own stops).
 */
export async function getLiveRoute(lesson: { id: string; instructorId: string; startsAt: Date }, now = new Date()): Promise<LiveRoute | null> {
  if (schoolDay(lesson.startsAt) !== schoolDay(now)) return null;
  try {
    const routes = await loadRoutes(lesson.startsAt, { instructorId: lesson.instructorId, now });
    const route = routes.find((r) => r.stops.some((s) => s.id === lesson.id));
    const stop = route?.stops.find((s) => s.id === lesson.id);
    if (!route || !stop || !route.car) return null;

    const waiting = stop.stopStatus === "pending" || stop.stopStatus === "en_route";
    const position = route.position;
    const pickup: Point | null = stop.pickupLat != null && stop.pickupLng != null ? [stop.pickupLng, stop.pickupLat] : null;
    const split = splitPath(route.path, position);
    // Until the learner is on board only the road to their door matters.
    const ahead = waiting && pickup ? cutAt(split.ahead, { lat: pickup[1], lng: pickup[0] }) : split.ahead;

    const driven = lengthKm(split.behind);
    const left = lengthKm(ahead);
    const eta = route.etas.find((e) => e.lessonId === lesson.id);
    const stale = !!position && now.getTime() - position.recordedAt.getTime() > 120_000;
    const arrival = waiting && !stale ? eta?.pickupEtaAt ?? null : null;
    return {
      estimated: route.estimated,
      stale,
      carName: route.car.name,
      carReg: route.car.regNumber,
      instructor: route.instructor?.name ?? null,
      car: position ? { recordedAt: position.recordedAt.toISOString(), lat: position.lat, lng: position.lng, heading: position.heading } : null,
      behind: split.behind,
      ahead,
      progress: position && driven + left > 0 ? driven / (driven + left) : null,
      pickup,
      stopStatus: stop.stopStatus,
      distanceKm: position && pickup && waiting ? haversineKm(position, { lat: pickup[1], lng: pickup[0] }) : null,
      arrivesAt: arrival ? clock.format(arrival) : null,
      minutes: arrival ? Math.max(0, Math.round((arrival.getTime() - now.getTime()) / 60_000)) : null,
    };
  } catch {
    return null;
  }
}
