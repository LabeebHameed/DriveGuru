import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, lt, ne } from "drizzle-orm";
import { getDb } from "@/db/client";
import { enrollments, lessons, pickups, routes, users, vehicleAssignments, vehiclePositions, vehicles } from "@/db/schema";
import { dueItems } from "@/features/admin/fleet/papers";
import { formatTime } from "@/lib/format";
import { env } from "@/server/env";
import { completeLesson } from "@/server/scheduling/booking";
import { findConflicts } from "@/server/scheduling/conflicts";
import { instructorBlocked } from "@/server/scheduling/instructor-rules";
import { ymd } from "../scheduling/rules";
import { newQrSecret, verifyVehicleQr } from "./qr";
import { findRoute, groupRoutes, loadDayStops, loadRouteRows, startOfDay } from "./routes";
import { shiftOf } from "./shift";
import { endsAtOf, NON_ROAD_KINDS } from "./route";
import { pickupOrder } from "./order";
import { drivingStop, nextStopStatus, stopToActivate } from "./stop-status";

export type Failure = { ok: false; status: 400 | 403 | 404 | 409; error: string };
const fail = (status: Failure["status"], error: string): Failure => ({ ok: false, status, error });

export type Assignment = typeof vehicleAssignments.$inferSelect;

export const openAssignmentOfInstructor = async (instructorId: string) => {
  const db = await getDb();
  const [a] = await db.select().from(vehicleAssignments).where(and(eq(vehicleAssignments.instructorId, instructorId), isNull(vehicleAssignments.endedAt)));
  return a ?? null;
};

export const openAssignmentOfVehicle = async (vehicleId: string) => {
  const db = await getDb();
  const [a] = await db.select().from(vehicleAssignments).where(and(eq(vehicleAssignments.vehicleId, vehicleId), isNull(vehicleAssignments.endedAt)));
  return a ?? null;
};

/** Mark the next pending stop `en_route` on a route (the car is idle at that point). */
export async function activateNextStops(routeId: string) {
  const db = await getDb();
  const [route] = await db.select().from(routes).where(eq(routes.id, routeId));
  if (!route) return;
  const day = new Date(`${route.date}T12:00:00`);
  const group = groupRoutes(await loadDayStops(day), [route])[0];
  if (!group) return;
  const open = group.stops.filter((s) => s.status === "scheduled");
  const id = stopToActivate(pickupOrder(open).map((i) => open[i]!));
  if (id) await db.update(lessons).set({ stopStatus: "en_route" }).where(eq(lessons.id, id));
}

/** The vehicle behind a scanned QR, or a failure. The signature uses the vehicle's current qr_secret. */
async function scannedVehicle(vehicleId: string, sig: string) {
  const db = await getDb();
  const [vehicle] = await db.select().from(vehicles).where(eq(vehicles.id, vehicleId));
  if (!vehicle || !verifyVehicleQr(vehicle.id, vehicle.qrSecret, sig, env.sessionSecret)) return null;
  return vehicle;
}

/** `routeId` is the car's route for the current shift (null when the car has none). */
export type CheckoutResult = { ok: true; assignment: Assignment; warnings: string[]; created: boolean; routeId: string | null } | Failure;

/** Instructor scans the car QR and takes the car out. */
export async function checkoutVehicle(input: { instructorId: string; vehicleId: string; sig: string; odometerKm?: number; now?: Date }): Promise<CheckoutResult> {
  const db = await getDb();
  const now = input.now ?? new Date();
  const vehicle = await scannedVehicle(input.vehicleId, input.sig);
  if (!vehicle) return fail(403, "This QR code is not valid. Ask the office for a fresh sticker.");
  if (vehicle.status === "breakdown" || vehicle.status === "retired") {
    return fail(409, `${vehicle.name} is ${vehicle.status === "breakdown" ? "broken down" : "retired"} and cannot be taken out.`);
  }

  if (vehicle.status === "in_service") return fail(409, "Vehicle in repair.");
  const date = ymd(now);
  const route = await findRoute(vehicle.id, date, shiftOf(now));

  const onCar = await openAssignmentOfVehicle(vehicle.id);
  if (onCar) {
    if (onCar.instructorId === input.instructorId) return { ok: true, assignment: onCar, warnings: [], created: false, routeId: route?.id ?? null };
    const [other] = await db.select({ name: users.name }).from(users).where(eq(users.id, onCar.instructorId));
    return fail(409, `${vehicle.name} is already out with ${other?.name ?? "another instructor"}.`);
  }
  const mine = await openAssignmentOfInstructor(input.instructorId);
  if (mine) {
    const [other] = await db.select({ name: vehicles.name }).from(vehicles).where(eq(vehicles.id, mine.vehicleId));
    return fail(409, `You already have ${other?.name ?? "a car"} out. Check it in first.`);
  }

  // Taking the route makes the scanner the instructor of its turns: they must be free for every one of them.
  if (route) {
    const turns = await db.select().from(lessons).where(and(eq(lessons.routeId, route.id), eq(lessons.status, "scheduled")));
    if (turns.length) {
      const start = startOfDay(now);
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      const mineElsewhere = await db
        .select()
        .from(lessons)
        .where(and(eq(lessons.instructorId, input.instructorId), ne(lessons.status, "cancelled"), gte(lessons.startsAt, start), lt(lessons.startsAt, end)));
      const own = new Set(turns.map((t) => t.id));
      const clash = mineElsewhere.find((o) => !own.has(o.id) && turns.some((t) => o.startsAt < endsAtOf(t) && t.startsAt < endsAtOf(o)));
      if (clash) {
        const at = clash.startsAt.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false });
        return fail(409, `You have another lesson at ${at} that clashes with ${vehicle.name}'s route. Ask the office to re-plan.`);
      }
    }
  }

  let assignment: Assignment | undefined;
  try {
    assignment = await db.transaction(async tx => {
      const [claimed] = await tx.update(vehicles).set({ instructor: input.instructorId, assigned: now })
        .where(and(eq(vehicles.id, vehicle.id), isNull(vehicles.instructor), eq(vehicles.status, "available"), eq(vehicles.qrSecret, vehicle.qrSecret)))
        .returning({ id: vehicles.id });
      if (!claimed) return undefined;
      const [row] = await tx.insert(vehicleAssignments)
        .values({ vehicleId: vehicle.id, instructorId: input.instructorId, startedAt: now, startOdometerKm: input.odometerKm ?? vehicle.odometerKm })
        .returning();
      return row;
    });
  } catch {
    // The one-open-row-per-car / per-instructor indexes caught a simultaneous checkout.
    return fail(409, "That car or your account was just checked out somewhere else.");
  }
  if (!assignment) return fail(409, "Could not check the car out.");

  const warnings = dueItems([{ ...vehicle }], ymd(now), 0)
    .filter((d) => d.status === "expired" && d.paper !== "nextServiceDueOn")
    .map((d) => `${d.label} for ${vehicle.name} expired on ${d.date}.`);

  if (route) {
    if (route.status === "planned") await db.update(routes).set({ status: "active" }).where(eq(routes.id, route.id));
    // The scanner becomes the instructor of the route's turns, but only of those they are free for (leave, shift, any other lesson):
    // the rest stay with their instructor and are listed in the warnings. (Overlaps with their own lessons were refused above.)
    const turns = await db.select().from(lessons).where(and(eq(lessons.routeId, route.id), eq(lessons.status, "scheduled")));
    const free: string[] = [];
    for (const t of turns) {
      if (t.instructorId === input.instructorId) continue;
      const conflicts = await findConflicts({ startsAt: t.startsAt, durationMinutes: t.durationMinutes, instructorId: input.instructorId, excludeLessonId: t.id });
      if (instructorBlocked(conflicts)) {
        warnings.push(`Your ${formatTime(t.startsAt)} turn on ${vehicle.name}'s route clashes with another lesson of yours, so it stays with its instructor. Ask the office to re-plan.`);
      } else {
        free.push(t.id);
      }
    }
    if (free.length) await db.update(lessons).set({ instructorId: input.instructorId }).where(inArray(lessons.id, free));
    await activateNextStops(route.id);
  }
  return { ok: true, assignment, warnings, created: true, routeId: route?.id ?? null };
}

export type CheckinResult = { ok: true; assignment: Assignment } | Failure;

/** Close the instructor's open assignment and update the car's odometer. */
export async function checkinVehicle(input: { instructorId: string; odometerKm?: number; now?: Date }): Promise<CheckinResult> {
  const db = await getDb();
  const open = await openAssignmentOfInstructor(input.instructorId);
  if (!open) return fail(409, "You have no car checked out.");
  if (input.odometerKm !== undefined && open.startOdometerKm !== null && input.odometerKm < open.startOdometerKm) {
    return fail(400, `The odometer cannot be below the start reading (${open.startOdometerKm} km).`);
  }
  const assignment = await db.transaction(async tx => {
    await tx.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.id, open.vehicleId)).for("update");
    const [rider] = await tx.select({ id: pickups.lesson }).from(pickups).where(eq(pickups.vehicle, open.vehicleId)).limit(1);
    if (rider) return null;
    const [closed] = await tx.update(vehicleAssignments)
      .set({ endedAt: input.now ?? new Date(), endOdometerKm: input.odometerKm ?? null })
      .where(and(eq(vehicleAssignments.id, open.id), isNull(vehicleAssignments.endedAt)))
      .returning();
    if (closed) await tx.update(vehicles).set({ instructor: null, assigned: null }).where(eq(vehicles.id, open.vehicleId));
    return closed;
  });
  if (assignment === null) return fail(409, "Resolve all pickups and drop off riders first.");
  if (!assignment) return fail(409, "You have no car checked out.");
  if (input.odometerKm !== undefined) {
    const [v] = await db.select({ odometerKm: vehicles.odometerKm }).from(vehicles).where(eq(vehicles.id, open.vehicleId));
    if (v && input.odometerKm > v.odometerKm) await db.update(vehicles).set({ odometerKm: input.odometerKm }).where(eq(vehicles.id, open.vehicleId));
  }
  return { ok: true, assignment };
}

export type PositionInput = { vehicleId?: string; assigned?: Date; lat: number; lng: number; speedKmh?: number; heading?: number; accuracyM?: number; recordedAt?: Date };

/** Store a GPS fix against the instructor's open assignment. */
export async function recordPosition(instructorId: string, p: PositionInput, now = new Date()): Promise<{ ok: true } | Failure> {
  const open = await openAssignmentOfInstructor(instructorId);
  if (!open) return fail(409, "No car is checked out. Scan the car QR first.");
  const db = await getDb();
  if ((p.vehicleId && p.vehicleId !== open.vehicleId) || (p.assigned && p.assigned.getTime() !== open.startedAt.getTime())) {
    return fail(409, "Vehicle assignment changed.");
  }
  // A phone clock running ahead must not put fixes in the future.
  const recordedAt = p.recordedAt && p.recordedAt <= now ? p.recordedAt : now;
  await db.insert(vehiclePositions).values({
    assignmentId: open.id,
    vehicleId: open.vehicleId,
    lat: p.lat,
    lng: p.lng,
    speedKmh: p.speedKmh ?? null,
    heading: p.heading ?? null,
    accuracyM: p.accuracyM ?? null,
    recordedAt,
  });
  return { ok: true };
}

const BOARD_BEFORE_MIN = 30;
const BOARD_AFTER_MIN = 60;

/** The car a learner should be in: the car of their route (the lesson's car), else the instructor's open car. */
async function carFor(lesson: { instructorId: string; vehicleId: string | null }) {
  const db = await getDb();
  const vehicleId = lesson.vehicleId ?? (await openAssignmentOfInstructor(lesson.instructorId))?.vehicleId;
  if (!vehicleId) return null;
  const [v] = await db.select({ name: vehicles.name, regNumber: vehicles.regNumber }).from(vehicles).where(eq(vehicles.id, vehicleId));
  return v ?? null;
}

export type BoardResult = { ok: true; lessonId: string } | Failure;

/** Learner scans the car QR to board. */
export async function boardLesson(input: { studentId: string; vehicleId: string; sig: string; now?: Date }): Promise<BoardResult> {
  const db = await getDb();
  const now = input.now ?? new Date();
  const vehicle = await scannedVehicle(input.vehicleId, input.sig);
  if (!vehicle) return fail(403, "This QR code is not valid.");

  // This learner's road lessons due around now.
  const from = new Date(now.getTime() - BOARD_BEFORE_MIN * 60_000);
  const to = new Date(now.getTime() + BOARD_AFTER_MIN * 60_000);
  const due = await db
    .select({ lesson: lessons })
    .from(lessons)
    .innerJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .where(and(eq(enrollments.studentId, input.studentId), eq(lessons.status, "scheduled"), gte(lessons.startsAt, from), lt(lessons.startsAt, to)))
    .orderBy(asc(lessons.startsAt));
  const road = due.map((d) => d.lesson).filter((l) => !NON_ROAD_KINDS.includes(l.kind));
  if (!road.length) return fail(409, "You have no lesson due right now.");

  const assignment = await openAssignmentOfVehicle(vehicle.id);
  const mine = assignment ? (road.find((l) => l.vehicleId === vehicle.id) ?? road.find((l) => l.instructorId === assignment.instructorId)) : undefined;
  if (!mine) {
    const yours = await carFor(road[0]!);
    return fail(409, yours ? `This isn't your car. Yours today is ${yours.name} (${yours.regNumber}).` : "This isn't your car. Ask your instructor which car you are in.");
  }
  if (mine.stopStatus === "boarded" || mine.stopStatus === "driving" || mine.stopStatus === "driven") return { ok: true, lessonId: mine.id };
  if (mine.stopStatus === "done" || mine.stopStatus === "skipped") return fail(409, "This lesson is already finished.");

  // The car turning up is proof the stop is under way, so a still-pending stop goes en_route then boarded.
  const next = nextStopStatus(mine.stopStatus === "pending" ? "en_route" : mine.stopStatus, "scan");
  if (!next) return fail(409, "This lesson cannot be boarded now.");
  await db
    .update(lessons)
    .set({ stopStatus: next, boardedAt: now, vehicleId: vehicle.id, instructorId: assignment!.instructorId })
    .where(eq(lessons.id, mine.id));
  // The car now heads for the next learner to collect.
  if (mine.routeId) await activateNextStops(mine.routeId);
  return { ok: true, lessonId: mine.id };
}

async function ownedLesson(instructorId: string, lessonId: string) {
  const db = await getDb();
  const [lesson] = await db.select().from(lessons).where(eq(lessons.id, lessonId));
  // Same answer for "missing" and "not yours".
  return lesson && lesson.instructorId === instructorId ? lesson : null;
}

/** The other learner on the same route (car, day, shift) who is at the wheel, if any. */
async function otherDriver(lesson: typeof lessons.$inferSelect) {
  if (!lesson.routeId) return null;
  const day = startOfDay(lesson.startsAt);
  const route = groupRoutes(await loadDayStops(day), await loadRouteRows(day)).find((r) => r.route.id === lesson.routeId);
  return route ? drivingStop(route.stops, lesson.id) : null;
}

export type DriveResult = { ok: true; lessonId: string; driveMinutes?: { planned: number; actual: number } } | Failure;

/** The learner takes the wheel: boarded -> driving. One learner drives per route at a time. */
export async function startDrive(input: { instructorId: string; lessonId: string; now?: Date }): Promise<DriveResult> {
  const db = await getDb();
  const lesson = await ownedLesson(input.instructorId, input.lessonId);
  if (!lesson) return fail(404, "Lesson not found.");
  if (lesson.stopStatus === "driving") return { ok: true, lessonId: lesson.id };
  const next = nextStopStatus(lesson.stopStatus, "drive_start");
  if (!next) {
    return fail(409, lesson.stopStatus === "pending" || lesson.stopStatus === "en_route" ? "The learner is not in the car yet. They scan the car QR to board first." : "This learner has already had their turn.");
  }
  const other = await otherDriver(lesson);
  if (other) return fail(409, `${other.studentName} is at the wheel. End their turn first.`);
  await db.update(lessons).set({ stopStatus: next, driveStartedAt: input.now ?? new Date() }).where(eq(lessons.id, lesson.id));
  return { ok: true, lessonId: lesson.id };
}

/** The turn ends: driving -> driven, and the lesson is completed through the normal completion path. */
export async function endDrive(input: { instructorId: string; lessonId: string; now?: Date }): Promise<DriveResult> {
  const db = await getDb();
  const now = input.now ?? new Date();
  const lesson = await ownedLesson(input.instructorId, input.lessonId);
  if (!lesson) return fail(404, "Lesson not found.");
  const next = nextStopStatus(lesson.stopStatus, "drive_end");
  if (!next) return fail(409, lesson.stopStatus === "driven" || lesson.stopStatus === "done" ? "This turn has already ended." : "This learner is not driving.");
  if (lesson.status === "scheduled") {
    const done = await completeLesson(lesson.id);
    if (!done.ok) return fail(409, done.error);
  } else if (lesson.status !== "completed") {
    return fail(409, "Only a scheduled lesson can be completed.");
  }
  await db.update(lessons).set({ stopStatus: next, driveEndedAt: now }).where(eq(lessons.id, lesson.id));
  const actual = Math.max(0, Math.round((now.getTime() - (lesson.driveStartedAt ?? now).getTime()) / 60_000));
  return { ok: true, lessonId: lesson.id, driveMinutes: { planned: lesson.durationMinutes, actual } };
}

export type DropResult = { ok: true; lessonId: string } | Failure;

/** Instructor takes the learner home: driven -> done. The lesson was already completed when the turn ended. */
export async function dropLesson(input: { instructorId: string; lessonId: string; now?: Date }): Promise<DropResult> {
  const db = await getDb();
  const lesson = await ownedLesson(input.instructorId, input.lessonId);
  if (!lesson) return fail(404, "Lesson not found.");
  if (lesson.stopStatus === "done") return { ok: true, lessonId: lesson.id };
  const next = nextStopStatus(lesson.stopStatus, "drop");
  if (!next) {
    return fail(409, lesson.stopStatus === "driving" ? "End the learner's drive before dropping them." : "The learner has not had their drive yet. Board, drive, then drop.");
  }
  await db.update(lessons).set({ stopStatus: next, droppedAt: input.now ?? new Date() }).where(eq(lessons.id, lesson.id));
  if (lesson.routeId) {
    // The last learner home finishes the route.
    const left = await db
      .select({ id: lessons.id })
      .from(lessons)
      .where(and(eq(lessons.routeId, lesson.routeId), eq(lessons.status, "scheduled"), ne(lessons.stopStatus, "done"), ne(lessons.stopStatus, "skipped")));
    const stillOpen = left.filter((l) => l.id !== lesson.id);
    if (!stillOpen.length) await db.update(routes).set({ status: "finished" }).where(eq(routes.id, lesson.routeId));
  }
  return { ok: true, lessonId: lesson.id };
}

/** New random secret: every printed sticker for the car stops working. */
export async function rotateQrSecret(vehicleId: string) {
  const db = await getDb();
  await db.update(vehicles).set({ qrSecret: newQrSecret(), qr: crypto.randomUUID() }).where(eq(vehicles.id, vehicleId));
}

/** Every open assignment with its latest position, recent trail and the stop it is on. */
export async function fleetLive(now = new Date()) {
  const db = await getDb();
  const open = await db
    .select({ a: vehicleAssignments, vehicleName: vehicles.name, regNumber: vehicles.regNumber, instructorName: users.name, instructorPhone: users.phone })
    .from(vehicleAssignments)
    .innerJoin(vehicles, eq(vehicles.id, vehicleAssignments.vehicleId))
    .innerJoin(users, eq(users.id, vehicleAssignments.instructorId))
    .where(isNull(vehicleAssignments.endedAt));
  if (!open.length) return [];

  const ids = open.map((o) => o.a.id);
  const fixes = await db.select().from(vehiclePositions).where(inArray(vehiclePositions.assignmentId, ids)).orderBy(desc(vehiclePositions.recordedAt));
  const stops = await loadDayStops(startOfDay(now));

  return open.map(({ a, vehicleName, regNumber, instructorName, instructorPhone }) => {
    const mine = fixes.filter((f) => f.assignmentId === a.id).slice(0, 30);
    const latest = mine[0] ?? null;
    const mineToday = stops.filter((s) => s.vehicleId === a.vehicleId);
    const current =
      mineToday.find((s) => s.stopStatus === "driving") ?? mineToday.find((s) => s.stopStatus === "boarded") ?? mineToday.find((s) => s.stopStatus === "en_route");
    return {
      assignmentId: a.id,
      startedAt: a.startedAt,
      vehicle: { id: a.vehicleId, name: vehicleName, regNumber },
      instructor: { id: a.instructorId, name: instructorName, phone: instructorPhone },
      position: latest
        ? { lat: latest.lat, lng: latest.lng, speedKmh: latest.speedKmh, heading: latest.heading, accuracyM: latest.accuracyM, recordedAt: latest.recordedAt }
        : null,
      trail: mine.map((f) => ({ lat: f.lat, lng: f.lng })).reverse(),
      currentStop: current
        ? { lessonId: current.id, learner: current.studentName, stopStatus: current.stopStatus, startsAt: current.startsAt, pickupAddress: current.pickupAddress }
        : null,
    };
  });
}

/** History of check-outs for a car (newest first). */
export async function assignmentHistory(vehicleId: string, limit = 20) {
  const db = await getDb();
  return db
    .select({ a: vehicleAssignments, instructorName: users.name })
    .from(vehicleAssignments)
    .innerJoin(users, eq(users.id, vehicleAssignments.instructorId))
    .where(eq(vehicleAssignments.vehicleId, vehicleId))
    .orderBy(desc(vehicleAssignments.startedAt))
    .limit(limit)
    .then((rows) => rows.map((r) => ({ ...r.a, instructorName: r.instructorName })));
}

