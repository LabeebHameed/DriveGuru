import { and, asc, eq, gte, lt, ne } from "drizzle-orm";
import { getDb } from "@/db/client";
import { enrollments, lessons } from "@/db/schema";
import { apiAuth } from "@/server/auth/api";
import { directions } from "@/server/routing/directions";
import { lineString } from "@/server/routing/dto";
import { NON_ROAD_KINDS } from "@/server/routing/route";
import { loadRoutes, startOfDay } from "@/server/routing/routes";
import { queryLessons } from "../../_lib/lessons";
import { getStudentProgress } from "../../_lib/progress";

export const dynamic = "force-dynamic";

/** The signed-in learner's day: the car, where it is, their place in the route, when they are collected and when their turn at the wheel starts, and their drive minutes. */
export async function GET() {
  const auth = await apiAuth(["student"]);
  if (auth instanceof Response) return auth;
  const db = await getDb();
  const now = new Date();
  const start = startOfDay(now);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  const mine = await db
    .select({ id: lessons.id, kind: lessons.kind, stopStatus: lessons.stopStatus, routeId: lessons.routeId })
    .from(lessons)
    .innerJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .where(and(eq(enrollments.studentId, auth.sub), ne(lessons.status, "cancelled"), gte(lessons.startsAt, start), lt(lessons.startsAt, end)))
    .orderBy(asc(lessons.startsAt));
  const next = mine.find((l) => !NON_ROAD_KINDS.includes(l.kind) && l.stopStatus !== "done" && l.stopStatus !== "skipped");
  if (!next) return Response.json({ lesson: null });

  const [lesson] = await queryLessons(eq(lessons.id, next.id));
  if (!lesson) return Response.json({ lesson: null });

  const routes = next.routeId ? await loadRoutes(start, { routeId: next.routeId, now }) : [];
  const route = routes.find((r) => r.stops.some((s) => s.id === lesson.id));
  const index = route ? route.stops.findIndex((s) => s.id === lesson.id) : -1;
  const eta = route?.etas.find((e) => e.lessonId === lesson.id) ?? null;

  const out = route?.car && route.car.source === "assignment" ? route.car : null;
  const position = out ? route!.position : null;
  const pickup = lesson.pickup;

  // Only the road from the car to this learner is shared, never the other learners' pickup points.
  let path: ReturnType<typeof lineString> = null;
  if (position && pickup) {
    const snap = (n: number) => Math.round(n * 1000) / 1000; // ~100 m: keeps the routing cache effective while the car moves
    const road = await directions([{ lat: snap(position.lat), lng: snap(position.lng) }, pickup]);
    path = lineString(road.path);
  }

  const progress = await getStudentProgress(auth.sub);

  return Response.json({
    lesson,
    car: out ? { name: out.name, reg: out.regNumber, position: position ? { lat: position.lat, lng: position.lng, heading: position.heading } : null, updatedAt: position?.recordedAt.toISOString() ?? null } : null,
    plannedCar: lesson.vehicle ? { name: lesson.vehicle.name, reg: lesson.vehicle.regNumber } : null,
    instructor: lesson.instructor,
    path,
    myStop: index >= 0 ? index + 1 : null,
    stopsAhead: eta?.stopsAhead ?? null,
    pickupEtaAt: eta?.pickupEtaAt?.toISOString() ?? null,
    driveTurnAt: eta?.driveTurnAt?.toISOString() ?? null,
    etaAt: eta?.etaAt.toISOString() ?? null,
    driveMinutes: progress?.driveMinutes ?? null,
    status: lesson.stopStatus,
  });
}
