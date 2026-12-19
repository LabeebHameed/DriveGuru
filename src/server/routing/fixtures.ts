import type { RouteLesson } from "./route";

/** Test helper: a lesson on 2026-12-21 at hh:mm local time. */
export function lesson(id: string, h: number, m = 0, over: Partial<RouteLesson> = {}): RouteLesson {
  return {
    id,
    instructorId: "ins1",
    vehicleId: "car1",
    kind: "course",
    status: "scheduled",
    startsAt: new Date(2026, 11, 21, h, m),
    durationMinutes: 45,
    pickupLat: 10.23,
    pickupLng: 76.2,
    routeOrder: null,
    stopStatus: "pending",
    ...over,
  };
}
