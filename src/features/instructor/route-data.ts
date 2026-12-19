import "server-only";
import { loadRoutes } from "@/server/routing/routes";
import { schoolBounds } from "@/features/student/report";
import type { Point } from "./route-view";

/** What the instructor's route map needs for one day, as plain data. */
export type RouteMapData = {
  /** Road lines [lng, lat] for each route of the day (the instructor's car, school -> stops -> school). */
  paths: Point[][];
  estimated: boolean;
  /** The car's latest GPS fix while it is out. */
  position: { lat: number; lng: number; recordedAt: string; heading: number | null } | null;
  /** Pickup point per lesson id, from the route when planned. */
  pickups: Record<string, Point>;
  /** Planned drive time of the whole run, in minutes (null when no route). */
  minutes: number | null;
};

const empty: RouteMapData = { paths: [], estimated: false, position: null, pickups: {}, minutes: null };

/** The instructor's planned routes for the school day containing `day`. Falls back to nothing when routing is unavailable. */
export async function getRouteMapData(instructorId: string, day: Date): Promise<RouteMapData> {
  // Noon India time: the routing module reads the calendar day in server-local time.
  const noon = new Date(schoolBounds(day).start.getTime() + 12 * 3_600_000);
  try {
    const routes = await loadRoutes(noon, { instructorId });
    if (!routes.length) return empty;
    const pickups: Record<string, Point> = {};
    let minutes = 0;
    for (const r of routes) {
      for (const s of r.stops) if (s.pickupLat != null && s.pickupLng != null) pickups[s.id] = [s.pickupLng, s.pickupLat];
      if (r.departAt && r.returnAt) minutes += Math.round((r.returnAt.getTime() - r.departAt.getTime()) / 60_000);
    }
    const fix = routes.find((r) => r.position)?.position ?? null;
    return {
      estimated: routes.some(route => route.estimated),
      paths: routes.map((r) => r.path).filter((p) => p.length > 1),
      position: fix ? { recordedAt: fix.recordedAt.toISOString(), lat: fix.lat, lng: fix.lng, heading: fix.heading } : null,
      pickups,
      minutes: minutes || null,
    };
  } catch {
    return empty;
  }
}
