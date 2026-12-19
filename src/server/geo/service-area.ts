import { haversineKm } from "./haversine";
import { SCHOOL, type LatLng } from "./school";

/** Whether a point is inside the school's service radius (straight-line distance). */
export function isInServiceArea(point: LatLng): { ok: boolean; distanceKm: number } {
  const distanceKm = haversineKm(SCHOOL, point);
  return { ok: distanceKm <= SCHOOL.radiusKm, distanceKm };
}

/**
 * Server-side rule for a form that carries a pickup point: refuse a point outside the area unless
 * the admin ticked "Allow outside service area". Returns an error message, or null when fine.
 */
export function serviceAreaError(point: LatLng | null | undefined, override: boolean): string | null {
  if (!point || override) return null;
  const { ok, distanceKm } = isInServiceArea(point);
  return ok ? null : `This pickup point is ${distanceKm.toFixed(1)} km from the school, outside the ${SCHOOL.radiusKm} km service area. Tick "Allow outside service area" to accept it anyway.`;
}
