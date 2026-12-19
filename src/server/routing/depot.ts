import { endsAtOf, type RouteLesson } from "./route";
import type { Leg } from "./leg";

const sum = (legs: (Leg | null)[]) => legs.reduce((t, l) => t + (l?.durationMin ?? 0), 0);

/** When the car must leave the school: the first turn's start minus every pickup drive (all learners are in the car before it begins). */
export function departAt(stops: Pick<RouteLesson, "startsAt">[], pickupLegs: (Leg | null)[]): Date | null {
  const first = stops[0];
  if (!first) return null;
  return new Date(first.startsAt.getTime() - sum(pickupLegs) * 60_000);
}

/** When the car is due back: the last turn's end plus every drop drive and the last drop's drive to the school. */
export function returnAt(stops: Pick<RouteLesson, "startsAt" | "durationMinutes">[], dropLegs: (Leg | null)[], returnLeg: Leg | null): Date | null {
  const last = stops.at(-1);
  if (!last) return null;
  return new Date(endsAtOf(last).getTime() + (sum(dropLegs) + (returnLeg?.durationMin ?? 0)) * 60_000);
}
