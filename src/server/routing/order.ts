import { haversineKm } from "../geo/haversine";
import { SCHOOL, type LatLng } from "../geo/school";
import { pickupOf, type RouteLesson } from "./route";

const school: LatLng = { lat: SCHOOL.lat, lng: SCHOOL.lng };

/**
 * Indices of `points` in nearest-neighbour order from `from` (ties: the earlier index). Entries with no point
 * cannot be placed, so they go last in their original order.
 */
export function nearestNeighbour(from: LatLng, points: (LatLng | null)[]): number[] {
  const left = points.map((p, i) => ({ p, i })).filter((x): x is { p: LatLng; i: number } => x.p !== null);
  const order: number[] = [];
  let at = from;
  while (left.length) {
    let best = 0;
    for (let j = 1; j < left.length; j++) if (haversineKm(at, left[j]!.p) < haversineKm(at, left[best]!.p)) best = j;
    const [next] = left.splice(best, 1);
    order.push(next!.i);
    at = next!.p;
  }
  points.forEach((p, i) => p === null && order.push(i));
  return order;
}

type Stops = Pick<RouteLesson, "pickupLat" | "pickupLng">[];

/** Where the car is when the turns are over: the pickup point of the last turn (the school if that learner has no pin). */
export function turnsEndPoint(stops: Stops): LatLng {
  return (stops.length ? pickupOf(stops[stops.length - 1]!) : null) ?? school;
}

/** Pickup order (indices into `stops`, which are in turn order): nearest neighbour from the school. */
export const pickupOrder = (stops: Stops): number[] => nearestNeighbour(school, stops.map((s) => pickupOf(s)));

/** Drop order: nearest neighbour from the last turn's pickup point. */
export const dropOrder = (stops: Stops): number[] => nearestNeighbour(turnsEndPoint(stops), stops.map((s) => pickupOf(s)));
