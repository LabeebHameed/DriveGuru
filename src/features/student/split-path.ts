import { haversineKm } from "@/server/geo/haversine";

/** A [lng, lat] pair, as in the road paths and MapLibre. */
export type Point = [number, number];
type LatLng = { lat: number; lng: number };

const toLatLng = ([lng, lat]: Point): LatLng => ({ lat, lng });

/** The point on the path closest to `at`, with the segment it sits on (planar maths: paths are short). */
function project(path: Point[], at: LatLng) {
  const cos = Math.cos((at.lat * Math.PI) / 180);
  let best = { segment: 0, point: path[0]!, distance: Infinity };
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, ay] = path[i]!;
    const [bx, by] = path[i + 1]!;
    const dx = (bx - ax) * cos;
    const dy = by - ay;
    const length = dx * dx + dy * dy;
    const t = length === 0 ? 0 : Math.max(0, Math.min(1, (((at.lng - ax) * cos) * dx + (at.lat - ay) * dy) / length));
    const point: Point = [ax + (bx - ax) * t, ay + (by - ay) * t];
    const distance = ((at.lng - point[0]) * cos) ** 2 + (at.lat - point[1]) ** 2;
    if (distance < best.distance) best = { segment: i, point, distance };
  }
  return best;
}

export function lengthKm(path: Point[]) {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += haversineKm(toLatLng(path[i - 1]!), toLatLng(path[i]!));
  return total;
}

/**
 * Split a road path at the point nearest the car: `behind` is what the car has driven (drawn solid), `ahead` what is
 * left (drawn dashed), `fraction` how much of the path is behind. Without a fix everything is ahead.
 */
export function splitPath(path: Point[], car: LatLng | null): { behind: Point[]; ahead: Point[]; fraction: number } {
  if (!car || path.length < 2) return { behind: [], ahead: path, fraction: 0 };
  const { segment, point } = project(path, car);
  const behind = [...path.slice(0, segment + 1), point];
  const ahead = [point, ...path.slice(segment + 1)];
  const total = lengthKm(path);
  return { behind, ahead, fraction: total === 0 ? 0 : Math.min(1, lengthKm(behind) / total) };
}

/** The part of a path up to the point nearest `target` (the route as far as the learner's pickup). */
export function cutAt(path: Point[], target: LatLng): Point[] {
  if (path.length < 2) return path;
  const { segment, point } = project(path, target);
  return [...path.slice(0, segment + 1), point];
}
