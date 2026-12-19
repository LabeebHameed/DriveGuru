import "server-only";
import { and, desc, eq, gte, inArray, isNull, lt, lte, ne, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db/client";
import { courses, enrollments, instructorLeave, leads, lessons, routes, users, vehicleAssignments, vehiclePositions, vehicles } from "@/db/schema";
import { isInServiceArea } from "../geo/service-area";
import type { LatLng } from "../geo/school";
import { startOfIstDay, withinShift, ymd, type Shift } from "../scheduling/rules";
import { directions as defaultDirections, type Directions } from "./directions";
import { departAt, returnAt } from "./depot";
import { etaForStop, type StopEta } from "./eta";
import type { Leg } from "./leg";
import { planRoute } from "./plan";
import { buildRoute, endsAtOf, NON_ROAD_KINDS, pickupOf, type RouteLesson } from "./route";
import { notRunningReason } from "./running";
import { shiftOf, type RouteShift } from "./shift";
import { routeWarnings, type CarBooking, type RouteWarning, type WarningStop } from "./warnings";

type VehicleType = "car" | "two_wheeler";

/** One lesson as a stop, with everything a screen needs to show it. */
export type DayStop = RouteLesson &
  WarningStop & {
    boardedAt: Date | null;
    driveStartedAt: Date | null;
    driveEndedAt: Date | null;
    droppedAt: Date | null;
    pickupAddress: string | null;
    studentId: string | null;
    needsRebooking: boolean;
    movedFromRouteId: string | null;
    studentName: string;
    studentPhone: string | null;
    vehicleName: string | null;
    vehicleReg: string | null;
  };

export type RouteCar = {
  id: string;
  name: string;
  regNumber: string;
  type: VehicleType;
  source: "assignment" | "planned";
  /** False when the car cannot be on the road that day (broken down, in service, retired, papers expired). */
  running: boolean;
  notRunningReason: string | null;
};

export type RouteRow = typeof routes.$inferSelect;

export type RouteView = {
  /** The route's id. */
  key: string;
  routeId: string;
  status: RouteRow["status"];
  date: string;
  shift: RouteShift;
  /** Who drives it: the instructor who has the car out, else the instructor on its lessons, else the planned one. */
  instructor: { id: string; name: string; phone: string | null } | null;
  plannedInstructorId: string | null;
  stops: DayStop[];
  /** The route's car. */
  car: RouteCar | null;
  assignmentId: string | null;
  /** Pickup and drop drives per stop (see `RoutePlan`), the order of each, and the drive from the last drop to the school. */
  pickupLegs: (Leg | null)[];
  dropLegs: (Leg | null)[];
  pickupOrder: number[];
  dropOrder: number[];
  returnLeg: Leg | null;
  /** When the car leaves the school, and when it is due back (null for a route with no stops). */
  departAt: Date | null;
  returnAt: Date | null;
  /** [lng, lat] pairs of the road line school -> stops -> school. */
  path: [number, number][];
  estimated: boolean;
  warnings: RouteWarning[];
  /** Instructors who could take the route when its planned instructor is on leave: on shift, not on leave and free during its turns. */
  freeInstructors: { id: string; name: string }[];
  etas: StopEta[];
  /** Latest GPS fix of the route's car while it is out. */
  position: { lat: number; lng: number; recordedAt: Date; speedKmh: number | null; heading: number | null } | null;
};

/** IST midnight of the day containing `d`. */
export const startOfDay = (d: Date) => startOfIstDay(d);

/** Every lesson of a day as a stop (all kinds and statuses; `buildRoute` filters). */
export async function loadDayStops(day: Date): Promise<DayStop[]> {
  const db = await getDb();
  const start = startOfDay(day);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const student = alias(users, "student");
  const rows = await db
    .select({
      l: lessons,
      studentId: enrollments.studentId,
      studentName: student.name,
      studentPhone: student.phone,
      leadName: leads.name,
      leadPhone: leads.phone,
      leadVehicleType: leads.vehicleType,
      courseVehicleType: courses.vehicleType,
      outsideOverride: enrollments.outsideAreaOverride,
      vehicleName: vehicles.name,
      vehicleReg: vehicles.regNumber,
      vehicleType: vehicles.type,
    })
    .from(lessons)
    .leftJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .leftJoin(student, eq(student.id, enrollments.studentId))
    .leftJoin(courses, eq(courses.id, enrollments.courseId))
    .leftJoin(leads, eq(leads.id, lessons.leadId))
    .leftJoin(vehicles, eq(vehicles.id, lessons.vehicleId))
    .where(and(gte(lessons.startsAt, start), lt(lessons.startsAt, end)));

  return rows.map((r) => {
    const l = r.l;
    const point = pickupOf(l);
    return {
      id: l.id,
      instructorId: l.instructorId,
      vehicleId: l.vehicleId,
      kind: l.kind,
      status: l.status,
      startsAt: l.startsAt,
      durationMinutes: l.durationMinutes,
      pickupLat: l.pickupLat,
      pickupLng: l.pickupLng,
      routeOrder: l.routeOrder,
      stopStatus: l.stopStatus,
      boardedAt: l.boardedAt,
      driveStartedAt: l.driveStartedAt,
      driveEndedAt: l.driveEndedAt,
      droppedAt: l.droppedAt,
      pickupAddress: l.pickupAddress,
      routeId: l.routeId,
      needsRebooking: l.needsRebooking,
      movedFromRouteId: l.movedFromRouteId,
      studentId: r.studentId,
      studentName: r.studentName ?? r.leadName ?? "Trial learner",
      studentPhone: r.studentPhone ?? r.leadPhone ?? null,
      vehicleName: r.vehicleName,
      vehicleReg: r.vehicleReg,
      label: r.studentName ?? r.leadName ?? "Trial learner",
      courseVehicleType: r.courseVehicleType ?? r.leadVehicleType ?? null,
      vehicleType: r.vehicleType,
      outsideArea: point ? !isInServiceArea(point).ok : false,
    };
  });
}

/** Latest GPS fix for an assignment. */
export async function latestPosition(assignmentId: string) {
  const db = await getDb();
  const [p] = await db.select().from(vehiclePositions).where(eq(vehiclePositions.assignmentId, assignmentId)).orderBy(desc(vehiclePositions.recordedAt)).limit(1);
  return p ?? null;
}

export type RouteGroup = { route: RouteRow; shift: RouteShift; instructorId: string | null; stops: DayStop[] };

/** Group a day's stops under the day's route rows (one per car and shift), without any network or position data. */
export function groupRoutes(stops: DayStop[], rows: RouteRow[]): RouteGroup[] {
  return rows
    .filter((r) => r.status !== "cancelled")
    .map((route) => {
      const mine = buildRoute(stops, { routeId: route.id, date: route.date, shift: route.shift });
      const counts = new Map<string, number>();
      for (const s of mine) counts.set(s.instructorId, (counts.get(s.instructorId) ?? 0) + 1);
      const instructorId = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? route.plannedInstructorId;
      return { route, shift: route.shift, instructorId, stops: mine };
    })
    .filter((g) => g.stops.length > 0);
}

/** The day's route rows (every status). */
export async function loadRouteRows(day: Date): Promise<RouteRow[]> {
  const db = await getDb();
  return db.select().from(routes).where(eq(routes.date, ymd(day)));
}

/** A day's routes with their stops (cancelled routes left out). */
export async function loadRouteGroups(day: Date): Promise<RouteGroup[]> {
  const [stops, rows] = await Promise.all([loadDayStops(day), loadRouteRows(day)]);
  return groupRoutes(stops, rows);
}

/** The route row of a car for a date and shift (not cancelled). */
export async function findRoute(vehicleId: string, date: string, shift: RouteShift): Promise<RouteRow | null> {
  const db = await getDb();
  const [r] = await db
    .select()
    .from(routes)
    .where(and(eq(routes.vehicleId, vehicleId), eq(routes.date, date), eq(routes.shift, shift), ne(routes.status, "cancelled")));
  return r ?? null;
}

/** The route row for a car and shift, created when it does not exist yet. */
export async function ensureRoute(input: { vehicleId: string; date: string; shift: RouteShift; plannedInstructorId?: string | null }): Promise<RouteRow> {
  const db = await getDb();
  const [existing] = await db
    .select()
    .from(routes)
    .where(and(eq(routes.vehicleId, input.vehicleId), eq(routes.date, input.date), eq(routes.shift, input.shift)));
  if (existing) {
    if (existing.status !== "cancelled") return existing;
    const [back] = await db.update(routes).set({ status: "planned", plannedInstructorId: input.plannedInstructorId ?? null }).where(eq(routes.id, existing.id)).returning();
    return back!;
  }
  const [row] = await db
    .insert(routes)
    .values({ vehicleId: input.vehicleId, date: input.date, shift: input.shift, plannedInstructorId: input.plannedInstructorId ?? null })
    .returning();
  return row!;
}

export type LoadRoutesOptions = { instructorId?: string; routeId?: string; vehicleId?: string; shift?: RouteShift; directions?: Directions; now?: Date };

/**
 * The day's routes with road legs, warnings and (for a route whose car is out) ETAs.
 * `directions` and `now` are injectable for tests.
 */
export async function loadRoutes(day: Date, opts: LoadRoutesOptions = {}): Promise<RouteView[]> {
  const db = await getDb();
  const directions = opts.directions ?? defaultDirections;
  const now = opts.now ?? new Date();
  const date = ymd(day);
  const start = startOfDay(day);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  const all = await loadRouteGroups(day);
  const groups = all.filter(
    (g) =>
      (!opts.routeId || g.route.id === opts.routeId) &&
      (!opts.vehicleId || g.route.vehicleId === opts.vehicleId) &&
      (!opts.shift || g.shift === opts.shift) &&
      (!opts.instructorId || g.stops.some((s) => s.instructorId === opts.instructorId)),
  );
  if (!groups.length) return [];

  const people = await db.select({ id: users.id, name: users.name, phone: users.phone, shift: users.shift, active: users.active }).from(users).where(eq(users.role, "instructor"));
  const person = new Map(people.map((p) => [p.id, p]));
  const leaveToday = new Set(
    (await db.select({ id: instructorLeave.instructorId }).from(instructorLeave).where(and(lte(instructorLeave.fromDate, date), gte(instructorLeave.toDate, date)))).map((l) => l.id),
  );
  const fleet = await db.select().from(vehicles);
  const car = new Map(fleet.map((v) => [v.id, v]));

  // Assignments that touch this day.
  const assignments = await db
    .select()
    .from(vehicleAssignments)
    .where(and(lt(vehicleAssignments.startedAt, end), or(isNull(vehicleAssignments.endedAt), gte(vehicleAssignments.endedAt, start))));

  const bookings = (excludeKey: string): CarBooking[] =>
    all
      .filter((g) => g.route.id !== excludeKey)
      .flatMap((g) => g.stops.map((s) => ({ routeKey: g.route.id, vehicleId: s.vehicleId, from: s.startsAt, to: endsAtOf(s) })));

  return Promise.all(
    groups.map(async (g): Promise<RouteView> => {
      const key = g.route.id;
      const shiftFrom = new Date(start.getTime() + (g.shift === "morning" ? 0 : 13 * 3_600_000));
      const shiftTo = new Date(start.getTime() + (g.shift === "morning" ? 13 : 24) * 3_600_000);
      const assignment = assignments.find((a) => a.vehicleId === g.route.vehicleId && a.startedAt < shiftTo && (a.endedAt === null || a.endedAt > shiftFrom));
      const carRow = car.get(g.route.vehicleId);
      const reason = carRow ? notRunningReason(carRow, date) : null;
      const routeCar: RouteCar | null = carRow
        ? {
            id: carRow.id,
            name: carRow.name,
            regNumber: carRow.regNumber,
            type: carRow.type,
            source: assignment ? "assignment" : "planned",
            running: reason === null,
            notRunningReason: reason,
          }
        : null;

      const stops = g.stops.map((s) => (routeCar ? { ...s, vehicleType: routeCar.type } : s));
      const plan = await planRoute(stops, directions);
      const warnings = routeWarnings(stops, { pickupLegs: plan.pickupLegs, dropLegs: plan.dropLegs, returnLeg: plan.returnLeg, shift: g.shift }, bookings(key));
      if (routeCar && !routeCar.running && stops.length) {
        warnings.unshift({
          kind: "vehicle_not_running",
          level: "error",
          lessonId: stops[0]!.id,
          message: `${routeCar.name} is not running (${routeCar.notRunningReason}). Re-plan to move this route.`,
        });
      }

      let freeInstructors: RouteView["freeInstructors"] = [];
      const planned = g.route.plannedInstructorId;
      if (planned && leaveToday.has(planned) && stops.length && ["planned", "active"].includes(g.route.status)) {
        warnings.unshift({
          kind: "planned_instructor_on_leave",
          level: "warning",
          lessonId: stops[0]!.id,
          message: `${person.get(planned)?.name ?? "The planned instructor"} is on leave. Pick another instructor for this route (anyone who scans the car still takes it).`,
        });
        const from = stops[0]!.startsAt;
        const to = endsAtOf(stops.at(-1)!);
        const busyIds = new Set(all.filter((o) => o.route.id !== key).flatMap((o) => o.stops.filter((s) => s.startsAt < to && endsAtOf(s) > from).map((s) => s.instructorId)));
        freeInstructors = people
          .filter((i) => i.active && !leaveToday.has(i.id) && !busyIds.has(i.id) && i.id !== planned && withinShift(i.shift as Shift | null, from, Math.round((to.getTime() - from.getTime()) / 60_000)))
          .map((i) => ({ id: i.id, name: i.name }));
      }

      const fix = assignment && !assignment.endedAt ? await latestPosition(assignment.id) : null;
      const position = fix ? { lat: fix.lat, lng: fix.lng, recordedAt: fix.recordedAt, speedKmh: fix.speedKmh, heading: fix.heading } : null;
      const etas = ymd(now) === date ? etaForStop(stops, position as LatLng | null, now, plan.pickupLegs, plan.pickupOrder) : [];

      const driverId = assignment?.instructorId ?? g.instructorId;
      const p = driverId ? person.get(driverId) : undefined;
      return {
        key,
        routeId: g.route.id,
        status: g.route.status,
        date,
        shift: g.shift,
        instructor: driverId ? { id: driverId, name: p?.name ?? "Instructor", phone: p?.phone ?? null } : null,
        plannedInstructorId: g.route.plannedInstructorId,
        stops,
        car: routeCar,
        assignmentId: assignment?.id ?? null,
        pickupLegs: plan.pickupLegs,
        dropLegs: plan.dropLegs,
        pickupOrder: plan.pickupOrder,
        dropOrder: plan.dropOrder,
        returnLeg: plan.returnLeg,
        departAt: departAt(stops, plan.pickupLegs),
        returnAt: returnAt(stops, plan.dropLegs, plan.returnLeg),
        path: plan.path,
        estimated: plan.estimated,
        warnings,
        freeInstructors,
        etas,
        position,
      };
    }),
  ).then((rs) => rs.sort((a, b) => (a.car?.name ?? "").localeCompare(b.car?.name ?? "", undefined, { numeric: true }) || (a.shift === "morning" ? -1 : 1)));
}

export type MovedLesson = { lessonId: string; learner: string; startsAt: Date; carName: string | null; carReg: string | null; instructorName: string | null; needsRebooking: boolean };
export type MovedRoute = { route: RouteRow; carName: string; carReg: string; lessons: MovedLesson[] };

/** Cancelled routes of the day and where each learner went (or that they need a new slot). */
export async function loadMovedRoutes(day: Date): Promise<MovedRoute[]> {
  const db = await getDb();
  const cancelled = (await loadRouteRows(day)).filter((r) => r.status === "cancelled");
  if (!cancelled.length) return [];
  const stops = await loadDayStopsMovedFrom(cancelled.map((r) => r.id));
  const fleet = await db.select({ id: vehicles.id, name: vehicles.name, regNumber: vehicles.regNumber }).from(vehicles).where(inArray(vehicles.id, cancelled.map((r) => r.vehicleId)));
  const car = new Map(fleet.map((v) => [v.id, v]));
  return cancelled.map((route) => ({
    route,
    carName: car.get(route.vehicleId)?.name ?? "Car",
    carReg: car.get(route.vehicleId)?.regNumber ?? "",
    lessons: stops.filter((s) => s.movedFromRouteId === route.id),
  }));
}

async function loadDayStopsMovedFrom(routeIds: string[]): Promise<(MovedLesson & { movedFromRouteId: string | null })[]> {
  const db = await getDb();
  const student = alias(users, "student");
  const instructor = alias(users, "instructor_user");
  const rows = await db
    .select({ l: lessons, student: student.name, lead: leads.name, instructor: instructor.name, carName: vehicles.name, carReg: vehicles.regNumber })
    .from(lessons)
    .leftJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .leftJoin(student, eq(student.id, enrollments.studentId))
    .leftJoin(leads, eq(leads.id, lessons.leadId))
    .leftJoin(instructor, eq(instructor.id, lessons.instructorId))
    .leftJoin(vehicles, eq(vehicles.id, lessons.vehicleId))
    .where(inArray(lessons.movedFromRouteId, routeIds));
  return rows
    .map((r) => ({
      lessonId: r.l.id,
      learner: r.student ?? r.lead ?? "Trial learner",
      startsAt: r.l.startsAt,
      carName: r.carName,
      carReg: r.carReg,
      instructorName: r.instructor,
      needsRebooking: r.l.needsRebooking,
      movedFromRouteId: r.l.movedFromRouteId,
    }))
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

/** Scheduled lessons waiting for a new slot because their car stopped running and nothing could take them. */
export async function loadNeedsRebooking(): Promise<MovedLesson[]> {
  const db = await getDb();
  const student = alias(users, "student");
  const instructor = alias(users, "instructor_user");
  const rows = await db
    .select({ l: lessons, student: student.name, lead: leads.name, instructor: instructor.name })
    .from(lessons)
    .leftJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .leftJoin(student, eq(student.id, enrollments.studentId))
    .leftJoin(leads, eq(leads.id, lessons.leadId))
    .leftJoin(instructor, eq(instructor.id, lessons.instructorId))
    .where(and(eq(lessons.needsRebooking, true), eq(lessons.status, "scheduled")));
  return rows
    .map((r) => ({ lessonId: r.l.id, learner: r.student ?? r.lead ?? "Trial learner", startsAt: r.l.startsAt, carName: null, carReg: null, instructorName: r.instructor, needsRebooking: true }))
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

export type ScooterClass = { lessonId: string; learner: string; startsAt: Date; durationMinutes: number; instructorName: string | null; status: string };
export type ScooterGroup = {
  shift: RouteShift;
  vehicle: { id: string; name: string; regNumber: string; running: boolean; reason: string | null } | null;
  classes: ScooterClass[];
};

/** Scooter classes of a day (two-wheeler, the learner comes to the school), per shift and scooter. */
export async function loadScooterClasses(day: Date): Promise<ScooterGroup[]> {
  const db = await getDb();
  const date = ymd(day);
  const start = startOfDay(day);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const student = alias(users, "student");
  const instructor = alias(users, "instructor_user");
  const rows = await db
    .select({
      l: lessons,
      student: student.name,
      lead: leads.name,
      instructor: instructor.name,
      v: vehicles,
      courseType: courses.vehicleType,
    })
    .from(lessons)
    .leftJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .leftJoin(student, eq(student.id, enrollments.studentId))
    .leftJoin(courses, eq(courses.id, enrollments.courseId))
    .leftJoin(leads, eq(leads.id, lessons.leadId))
    .leftJoin(instructor, eq(instructor.id, lessons.instructorId))
    .leftJoin(vehicles, eq(vehicles.id, lessons.vehicleId))
    .where(and(gte(lessons.startsAt, start), lt(lessons.startsAt, end), ne(lessons.status, "cancelled")));
  const groups = new Map<string, ScooterGroup>();
  for (const r of rows) {
    if (NON_ROAD_KINDS.includes(r.l.kind)) continue;
    if (r.v?.type !== "two_wheeler" && r.courseType !== "two_wheeler") continue;
    const shift = shiftOf(r.l.startsAt);
    const k = `${shift}:${r.v?.id ?? "none"}`;
    const reason = r.v ? notRunningReason(r.v, date) : null;
    const g = groups.get(k) ?? {
      shift,
      vehicle: r.v ? { id: r.v.id, name: r.v.name, regNumber: r.v.regNumber, running: reason === null, reason } : null,
      classes: [],
    };
    g.classes.push({ lessonId: r.l.id, learner: r.student ?? r.lead ?? "Trial learner", startsAt: r.l.startsAt, durationMinutes: r.l.durationMinutes, instructorName: r.instructor, status: r.l.status });
    groups.set(k, g);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, classes: g.classes.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()) }))
    .sort((a, b) => (a.shift === b.shift ? Number(!a.vehicle) - Number(!b.vehicle) || (a.vehicle?.name ?? "").localeCompare(b.vehicle?.name ?? "", undefined, { numeric: true }) : a.shift === "morning" ? -1 : 1));
}
