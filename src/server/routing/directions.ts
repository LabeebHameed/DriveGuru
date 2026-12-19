import { env } from "../env";
import type { LatLng } from "../geo/school";
import { estimateLeg, type Leg } from "./leg";

/** A drive through several points: one leg per hop and the line to draw ([lng, lat] pairs). */
export type RoadRoute = { legs: Leg[]; path: [number, number][]; estimated: boolean };
export type Directions = (points: LatLng[]) => Promise<RoadRoute>;

type Fetch = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

export type DirectionsOptions = {
  fetch?: Fetch;
  /** Mapbox token, or a getter so env is read at call time. Without one, public OSRM is used. */
  mapboxToken?: string | (() => string | undefined);
  osrmUrl?: string;
  timeoutMs?: number;
  /** How long a haversine fallback is remembered (real answers are kept for good). */
  estimateTtlMs?: number;
  now?: () => number;
  cache?: Map<string, { route: RoadRoute; expiresAt: number }>;
};

const MAPBOX_MAX_POINTS = 25;
const MAX_CACHE = 500;
const key = (points: LatLng[]) => points.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join("|");
const lngLat = (points: LatLng[]) => points.map((p) => `${p.lng},${p.lat}`).join(";");

/** Mapbox and OSRM answer with the same shape: routes[0].legs[{distance m, duration s}] and a GeoJSON geometry. */
function parse(json: unknown, hops: number): RoadRoute | null {
  const route = (json as { routes?: { legs?: { distance: number; duration: number }[]; geometry?: { coordinates?: [number, number][] } }[] })?.routes?.[0];
  if (!route?.legs || route.legs.length !== hops || !route.geometry?.coordinates) return null;
  return {
    legs: route.legs.map((l) => ({ distanceKm: l.distance / 1000, durationMin: l.duration / 60 })),
    path: route.geometry.coordinates,
    estimated: false,
  };
}

/**
 * Road routing with a fallback chain: Mapbox Directions (when a token is set) -> public OSRM ->
 * haversine x 1.4 at 25 km/h flagged `estimated`. Results are cached in memory by coordinate key.
 * Everything that touches the network is injectable, so tests never call out.
 */
export function createDirections(opts: DirectionsOptions = {}): Directions {
  const doFetch = opts.fetch ?? (globalThis.fetch as unknown as Fetch);
  const osrm = opts.osrmUrl ?? "https://router.project-osrm.org";
  const timeoutMs = opts.timeoutMs ?? 4000;
  const estimateTtlMs = opts.estimateTtlMs ?? 60_000;
  const now = opts.now ?? Date.now;
  const cache = opts.cache ?? new Map<string, { route: RoadRoute; expiresAt: number }>();

  async function tryGet(url: string, hops: number): Promise<RoadRoute | null> {
    try {
      const res = await doFetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      return res.ok ? parse(await res.json(), hops) : null;
    } catch {
      return null;
    }
  }

  return async (points) => {
    if (points.length < 2) return { legs: [], path: points.map((p) => [p.lng, p.lat]), estimated: false };
    const k = key(points);
    const hit = cache.get(k);
    if (hit && hit.expiresAt > now()) return hit.route;

    const hops = points.length - 1;
    const token = typeof opts.mapboxToken === "function" ? opts.mapboxToken() : opts.mapboxToken;
    let route: RoadRoute | null = null;
    if (token && points.length <= MAPBOX_MAX_POINTS) {
      route = await tryGet(`https://api.mapbox.com/directions/v5/mapbox/driving/${lngLat(points)}?geometries=geojson&overview=full&access_token=${encodeURIComponent(token)}`, hops);
    }
    route ??= await tryGet(`${osrm}/route/v1/driving/${lngLat(points)}?overview=full&geometries=geojson`, hops);
    route ??= {
      legs: points.slice(1).map((p, i) => estimateLeg(points[i]!, p)),
      path: points.map((p) => [p.lng, p.lat]),
      estimated: true,
    };

    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
    cache.set(k, { route, expiresAt: route.estimated ? now() + estimateTtlMs : Number.POSITIVE_INFINITY });
    return route;
  };
}

/** The app-wide router: Mapbox when MAPBOX_TOKEN is set, else public OSRM, else an estimate. Shares one cache per server process. */
export const directions: Directions = createDirections({ mapboxToken: () => env.mapboxToken });
