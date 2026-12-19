import type { LatLng } from "./school";

/** GeoJSON polygon ring approximating a circle of `radiusKm` around `center` (for drawing the service area). */
export function circlePolygon(center: LatLng, radiusKm: number, steps = 96): [number, number][] {
  const kmPerLat = 111.32;
  const kmPerLng = 111.32 * Math.cos((center.lat * Math.PI) / 180);
  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * 2 * Math.PI;
    ring.push([center.lng + (radiusKm * Math.sin(a)) / kmPerLng, center.lat + (radiusKm * Math.cos(a)) / kmPerLat]);
  }
  return ring;
}
