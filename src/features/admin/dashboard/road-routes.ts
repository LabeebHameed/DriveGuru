import { MercatorCoordinate } from "mapbox-gl/esm";
import { radius, unitsPerKm, type Point } from "./geography";

type Coordinate = [longitude: number, latitude: number];

export const schoolLocation = MercatorCoordinate.fromLngLat([76.307, 9.996]);
export const mercatorUnitsPerUnit = schoolLocation.meterInMercatorCoordinateUnits() * 1000 / unitsPerKm;

const waypoints = {
  "DG-048": [[76.306, 9.998], [76.321, 10.009], [76.339, 9.993], [76.318, 9.983]],
  "DG-012": [[76.312, 10.021], [76.299, 10.043], [76.282, 10.029], [76.289, 10.011]],
  "DG-023": [[76.348, 10.017], [76.367, 10.029], [76.365, 10.006], [76.344, 10.003]],
  "DG-059": [[76.293, 9.989], [76.292, 9.972], [76.303, 9.978], [76.299, 9.999]],
  "DG-081": [[76.318, 9.966], [76.344, 9.972], [76.336, 9.956], [76.317, 9.954]],
  "DG-035": [[76.278, 9.982], [76.281, 10.008]],
  "DG-064": [[76.332, 10.034], [76.324, 10.016]],
  "DG-077": [[76.345, 9.947], [76.367, 9.964]],
} satisfies Record<string, Coordinate[]>;

export type RoadRoute = { coordinates: Coordinate[]; points: Point[]; offsets: number[]; length: number };
export type RoadRoutes = Partial<Record<string, RoadRoute>>;

async function fetchRoadRoute(stops: Coordinate[], token: string, signal: AbortSignal): Promise<RoadRoute> {
  const drivingLoop = stops.length > 2;
  const coordinates = drivingLoop ? [...stops, stops[0]!] : stops;
  const url = new URL(`https://api.mapbox.com/directions/v5/mapbox/driving/${coordinates.join(";")}`);
  url.search = new URLSearchParams({
    access_token: token,
    geometries: "geojson",
    overview: "full",
    exclude: "ferry",
  }).toString();

  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Directions HTTP ${response.status}`);
  const result = await response.json() as { routes?: { geometry: { coordinates: Coordinate[] } }[] };
  const geometry = result.routes?.[0]?.geometry.coordinates;
  if (!geometry || geometry.length < 2) throw new Error("Directions returned no road route");

  const points: Point[] = [];
  const offsets: number[] = [];
  let length = 0;
  for (const coordinate of geometry) {
    const projected = MercatorCoordinate.fromLngLat(coordinate);
    const point = {
      x: (projected.x - schoolLocation.x) / mercatorUnitsPerUnit,
      y: (projected.y - schoolLocation.y) / mercatorUnitsPerUnit,
    };
    if (Math.hypot(point.x, point.y) > radius) throw new Error("Road route exceeds the school radius");
    const previous = points.at(-1);
    if (previous) {
      const segment = Math.hypot(point.x - previous.x, point.y - previous.y);
      if (segment === 0) continue;
      length += segment;
    }
    points.push(point);
    offsets.push(length);
  }
  if (length === 0) throw new Error("Directions returned a zero-length route");
  return { coordinates: geometry, points, offsets, length };
}

export async function loadRoadRoutes(token: string, signal: AbortSignal): Promise<RoadRoutes> {
  const routes = await Promise.all(Object.entries(waypoints).map(async ([id, stops]) => {
    try {
      return [id, await fetchRoadRoute(stops, token, signal)] as const;
    } catch {
      return [id, undefined] as const;
    }
  }));
  return Object.fromEntries(routes);
}

export function pointOnRoad(route: RoadRoute, traveled: number) {
  const offset = traveled % route.length;
  let start = 0;
  let end = route.offsets.length - 1;
  while (end - start > 1) {
    const middle = Math.floor((start + end) / 2);
    if (route.offsets[middle]! <= offset) start = middle;
    else end = middle;
  }
  const a = route.points[start]!;
  const b = route.points[end]!;
  const fraction = (offset - route.offsets[start]!) / (route.offsets[end]! - route.offsets[start]!);
  return {
    x: a.x + (b.x - a.x) * fraction,
    y: a.y + (b.y - a.y) * fraction,
    angle: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI,
  };
}
