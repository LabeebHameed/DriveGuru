import type { RouteLesson, StopStatus } from "./route";

export type StopEvent = "start" | "scan" | "drive_start" | "drive_end" | "drop" | "skip";

/**
 * pending -> en_route (start) -> boarded (scan: picked up) -> driving (drive_start) -> driven (drive_end)
 * -> done (drop: taken home). pending|en_route can be skipped.
 */
const TRANSITIONS: Record<StopStatus, Partial<Record<StopEvent, StopStatus>>> = {
  pending: { start: "en_route", skip: "skipped" },
  en_route: { scan: "boarded", skip: "skipped" },
  boarded: { drive_start: "driving" },
  driving: { drive_end: "driven" },
  driven: { drop: "done" },
  done: {},
  skipped: {},
};

/** The status after `event`, or null when the event is not allowed from `from`. */
export function nextStopStatus(from: StopStatus, event: StopEvent): StopStatus | null {
  return TRANSITIONS[from][event] ?? null;
}

export const isOpenStop = (s: StopStatus) => s !== "done" && s !== "skipped";

/** The learner is somewhere in the car or heading for it (not yet taken home). */
export const isInCar = (s: StopStatus) => s === "boarded" || s === "driving" || s === "driven";

/** Only one learner drives at a time: the other `driving` stop on the route, if any. */
export const drivingStop = <T extends Pick<RouteLesson, "id" | "stopStatus">>(stops: T[], exceptId?: string): T | null =>
  stops.find((s) => s.stopStatus === "driving" && s.id !== exceptId) ?? null;

/**
 * The stop to mark `en_route` next: the first pending stop in pickup order, once nobody is already being collected.
 * `stops` must be in pickup order.
 */
export function stopToActivate(stops: Pick<RouteLesson, "id" | "stopStatus">[]): string | null {
  if (stops.some((s) => s.stopStatus === "en_route")) return null;
  return stops.find((s) => s.stopStatus === "pending")?.id ?? null;
}
