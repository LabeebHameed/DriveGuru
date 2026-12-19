import { SCHOOL, type LatLng } from "../geo/school";
import type { Directions } from "./directions";
import type { Leg } from "./leg";
import { dropOrder, pickupOrder, turnsEndPoint } from "./order";
import { pickupOf, type RouteLesson } from "./route";

export type RoutePlan = {
  /** Indices into the stops (turn order): the order the car collects the learners / takes them home. */
  pickupOrder: number[];
  dropOrder: number[];
  /** `pickupLegs[i]` = drive to stop i's pickup from the previous pickup (the school for the first). Null when the stop has no pin. */
  pickupLegs: (Leg | null)[];
  /** `dropLegs[i]` = drive to stop i's home from the previous drop (the last turn's pickup point for the first). */
  dropLegs: (Leg | null)[];
  /** Drive from the last drop back to the school. */
  returnLeg: Leg | null;
  /** The road line school -> pickups -> drops -> school ([lng, lat] pairs). */
  path: [number, number][];
  estimated: boolean;
};

const school: LatLng = { lat: SCHOOL.lat, lng: SCHOOL.lng };

/**
 * The three-phase loop for stops given in turn order: school -> pickups (nearest neighbour) -> the driving turns
 * (in the car, no leg of their own) -> drops (nearest neighbour from the last turn's pickup point) -> school.
 */
export async function planRoute(stops: Pick<RouteLesson, "pickupLat" | "pickupLng">[], directions: Directions): Promise<RoutePlan> {
  const pickups = pickupOrder(stops);
  const drops = dropOrder(stops);
  const located = (order: number[]) => order.filter((i) => pickupOf(stops[i]!));
  const pick = located(pickups);
  const drop = located(drops);
  const empty: RoutePlan = { pickupOrder: pickups, dropOrder: drops, pickupLegs: stops.map(() => null), dropLegs: stops.map(() => null), returnLeg: null, path: [], estimated: false };
  if (pick.length === 0) return empty;

  const point = (i: number) => pickupOf(stops[i]!)!;
  const [out, back] = await Promise.all([
    directions([school, ...pick.map(point)]),
    directions([turnsEndPoint(stops), ...drop.map(point), school]),
  ]);
  const pickupLegs: (Leg | null)[] = stops.map(() => null);
  const dropLegs: (Leg | null)[] = stops.map(() => null);
  pick.forEach((i, n) => (pickupLegs[i] = out.legs[n] ?? null));
  drop.forEach((i, n) => (dropLegs[i] = back.legs[n] ?? null));
  return { ...empty, pickupLegs, dropLegs, returnLeg: back.legs[drop.length] ?? null, path: [...out.path, ...back.path], estimated: out.estimated || back.estimated };
}
