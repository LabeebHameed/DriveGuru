import { haversineKm } from "../geo/haversine";
import type { LatLng } from "../geo/school";

/** One drive between two points. */
export type Leg = { distanceKm: number; durationMin: number; estimated?: boolean };

/** Winding roads: straight-line distance times this is a fair road distance. */
export const DETOUR_FACTOR = 1.4;
export const FALLBACK_SPEED_KMH = 25;

/** Offline estimate of a drive: haversine x 1.4 at 25 km/h. */
export function estimateLeg(a: LatLng, b: LatLng): Leg {
  const distanceKm = haversineKm(a, b) * DETOUR_FACTOR;
  return { distanceKm, durationMin: (distanceKm / FALLBACK_SPEED_KMH) * 60, estimated: true };
}
