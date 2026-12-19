import "server-only";
import { and, asc, eq, gte, inArray, isNotNull, lt, lte, ne } from "drizzle-orm";
import { getDb } from "@/db/client";
import { enrollments, instructorLeave, lessons, routes, users, vehicles } from "@/db/schema";
import { formatTime } from "@/lib/format";
import { notify } from "@/server/notify";
import { conflictMessage, findConflicts, type Conflict } from "../scheduling/conflicts";
import { candidateInstructors, isFemale, NO_FEMALE_INSTRUCTOR } from "../scheduling/instructor-rules";
import { lessonMinutesFor, ymd, type Shift } from "../scheduling/rules";
import type { Busy } from "./reroute-plan";
import { placeOnRoute, routeSlots, type RouteSlot, type SlotCar, type SlotInstructor, type SlotRoute } from "./route-slots";
import { ensureRoute, startOfDay } from "./routes";
import { isRunning } from "./running";
import { shiftOf } from "./shift";

/** A lesson that is collected from the learner's home (an address or a pin). */
export const hasPickupPoint = (p: { pickupAddress?: string | null; pickupLat?: number | null }) => p.pickupLat != null || (p.pickupAddress ?? "").trim() !== "";

type Pickup = { lat: number; lng: number } | null;

/** Everything the pure planner needs for one day. `excludeLessonId` is the lesson being moved (it must not block itself). */
async function loadDay(day: Date, excludeLessonId?: string) {
  const db = await getDb();
  const start = startOfDay(day);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const key = ymd(start);

  const [fleet, people, leave, dayLessons, routeRows] = await Promise.all([
    db.select().from(vehicles).where(eq(vehicles.type, "car")),
    db.select({ id: users.id, name: users.name, shift: users.shift, gender: users.gender }).from(users).where(and(eq(users.role, "instructor"), eq(users.active, true))),
    db.select({ id: instructorLeave.instructorId }).from(instructorLeave).where(and(lte(instructorLeave.fromDate, key), gte(instructorLeave.toDate, key))),
    db
      .select({ l: lessons, learnerId: enrollments.studentId })
      .from(lessons)
      .leftJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
      .where(and(inArray(lessons.status, ["scheduled", "completed"]), gte(lessons.startsAt, start), lt(lessons.startsAt, end))),
    db.select().from(routes).where(and(eq(routes.date, key), inArray(routes.status, ["planned", "active"]))),
  ]);
  const rows = dayLessons.filter((r) => r.l.id !== excludeLessonId);
  const running = new Map(fleet.filter((v) => isRunning(v, key)).map((v) => [v.id, v]));
  const onLeave = new Set(leave.map((l) => l.id));

  const slotRoutes: SlotRoute[] = routeRows
    .filter((r) => running.has(r.vehicleId))
    .map((r) => {
      const mine = rows.filter((x) => x.l.routeId === r.id && x.l.status === "scheduled");
      const counts = new Map<string, number>();
      for (const m of mine) counts.set(m.l.instructorId, (counts.get(m.l.instructorId) ?? 0) + 1);
      return {
        id: r.id,
        vehicleId: r.vehicleId,
        shift: r.shift,
        status: r.status as "planned" | "active",
        instructorId: [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? r.plannedInstructorId,
        lessons: mine.map((m) => ({
          id: m.l.id,
          startsAt: m.l.startsAt,
          durationMinutes: m.l.durationMinutes,
          pickup: m.l.pickupLat != null && m.l.pickupLng != null ? { lat: m.l.pickupLat, lng: m.l.pickupLng } : null,
        })),
      };
    });
  const cars: SlotCar[] = [...running.values()].map((v) => ({ id: v.id, odometerKm: v.odometerKm }));
  const instructors: SlotInstructor[] = people.map((p) => ({ id: p.id, name: p.name, shift: p.shift as Shift | null, onLeave: onLeave.has(p.id), female: isFemale(p.gender) }));
  const busy: Busy[] = rows.map((r) => ({
    lessonId: r.l.id,
    instructorId: r.l.instructorId,
    vehicleId: r.l.vehicleId,
    learnerId: r.learnerId,
    from: r.l.startsAt,
    to: new Date(r.l.startsAt.getTime() + r.l.durationMinutes * 60_000),
  }));
  return { slotRoutes, cars, instructors, busy, carName: new Map(fleet.map((v) => [v.id, v])) };
}

export type SlotLabel = RouteSlot & { carName: string; regNumber: string; label: string };

const label = (s: RouteSlot, car: { name: string }) => `${car.name.split(" – ")[0]} · ${s.routeId ? `joins route of ${s.ridersBefore}` : "new route"}`;

/** Route-aware free times for a day: what `GET /api/availability` and the admin booking form offer for a car lesson with a pickup. */
export async function routeAwareSlots(q: {
  day: Date;
  durationMinutes?: number;
  pickup: Pickup;
  learnerId?: string | null;
  preferredInstructorId?: string | null;
  vehicleId?: string | null;
  notBefore?: Date;
}): Promise<SlotLabel[]> {
  const data = await loadDay(q.day);
  return routeSlots({
    day: startOfDay(q.day),
    durationMinutes: q.durationMinutes ?? lessonMinutesFor("car"),
    pickup: q.pickup,
    routes: data.slotRoutes,
    cars: data.cars,
    instructors: data.instructors,
    busy: data.busy,
    learnerId: q.learnerId,
    preferredInstructorId: q.preferredInstructorId,
    vehicleId: q.vehicleId,
    notBefore: q.notBefore ?? new Date(),
  }).map((s) => {
    const car = data.carName.get(s.vehicleId)!;
    return { ...s, carName: car.name, regNumber: car.regNumber, label: label(s, car) };
  });
}

export type NextTime = { startsAt: Date; label: string };
export type PlaceResult =
  | { ok: true; vehicleId: string; instructorId: string; routeId: string; joined: boolean }
  | { ok: false; error: string; conflicts: Conflict[]; next: NextTime[] };

const fmtNext = (next: SlotLabel[]) => next.map((s) => ({ startsAt: s.startsAt, label: `${formatTime(s.startsAt)} (${s.label})` }));

/**
 * A car lesson with a pickup joins a route at exactly `startsAt` (nearest pickups first) or starts a new route on a spare
 * running car. Writes only the route row (for a new route); the caller saves the lesson with the returned ids.
 */
export async function placeCarLesson(input: {
  startsAt: Date;
  durationMinutes: number;
  pickup: Pickup;
  learnerId?: string | null;
  /** An explicit choice (admin or API): constrains the placement. */
  instructorId?: string | null;
  vehicleId?: string | null;
  /** Who is preferred when nothing is explicit (the learner's own instructor). */
  preferredInstructorId?: string | null;
  /** The learner asked for a woman instructor. Applies when no instructor is chosen explicitly. */
  wantsFemale?: boolean;
  excludeLessonId?: string;
  now?: Date;
}): Promise<PlaceResult> {
  const data = await loadDay(input.startsAt, input.excludeLessonId);
  const shared = {
    day: startOfDay(input.startsAt),
    durationMinutes: input.durationMinutes,
    pickup: input.pickup,
    routes: data.slotRoutes,
    cars: data.cars,
    instructors: data.instructors,
    busy: data.busy,
    learnerId: input.learnerId,
    vehicleId: input.vehicleId,
    wantsFemale: !input.instructorId && !!input.wantsFemale,
    notBefore: input.now ?? new Date(),
  };
  const placed = placeOnRoute({ ...shared, startsAt: input.startsAt, instructorId: input.instructorId ?? (shared.wantsFemale ? undefined : input.preferredInstructorId), preferredInstructorId: input.preferredInstructorId });
  if (!placed.ok) {
    const next = placed.next.map((s) => ({ ...s, label: label(s, data.carName.get(s.vehicleId)!) })) as SlotLabel[];
    const list = fmtNext(next).map((n) => n.label).join(", ");
    const what = shared.wantsFemale ? "No route with a woman instructor can take" : "No route can take";
    return { ok: false, error: `${what} a lesson at ${formatTime(input.startsAt)}.${list ? ` Next times that fit: ${list}.` : " No other time fits that day."}`, conflicts: [], next: fmtNext(next) };
  }
  const { slot } = placed;
  // The shared conflict rule always has the last word.
  const conflicts = await findConflicts({ startsAt: input.startsAt, durationMinutes: input.durationMinutes, instructorId: slot.instructorId, vehicleId: slot.vehicleId, excludeLessonId: input.excludeLessonId });
  if (conflicts.length) return { ok: false, error: [...new Set(conflicts.map((c) => conflictMessage[c.kind]))].join(" "), conflicts, next: [] };

  if (slot.routeId) return { ok: true, vehicleId: slot.vehicleId, instructorId: slot.instructorId, routeId: slot.routeId, joined: true };
  const route = await ensureRoute({ vehicleId: slot.vehicleId, date: ymd(input.startsAt), shift: shiftOf(input.startsAt), plannedInstructorId: slot.instructorId });
  return { ok: true, vehicleId: slot.vehicleId, instructorId: slot.instructorId, routeId: route.id, joined: false };
}

export type ScooterResult = { ok: true; vehicleId: string; instructorId: string } | { ok: false; error: string; conflicts: Conflict[] };

/**
 * A scooter class (the learner comes to the school): needs a running scooter and a free instructor at that time.
 * An explicit `instructorId` is the only one tried. Otherwise the learner's own (`preferredInstructorId`), or when they asked
 * for a woman instructor any free woman instructor (their own first). The wanted scooter first, else any spare.
 */
export async function placeScooterLesson(input: {
  startsAt: Date;
  durationMinutes: number;
  instructorId?: string | null;
  preferredInstructorId?: string | null;
  wantsFemale?: boolean;
  vehicleId?: string | null;
  excludeLessonId?: string;
}): Promise<ScooterResult> {
  const db = await getDb();
  const day = ymd(input.startsAt);
  const people = await db.select({ id: users.id, gender: users.gender }).from(users).where(and(eq(users.role, "instructor"), eq(users.active, true)));
  const candidates = candidateInstructors({ explicitId: input.instructorId, preferredId: input.preferredInstructorId, wantsFemale: input.wantsFemale, instructors: people });
  if (!candidates.length) return { ok: false, error: input.wantsFemale && !input.instructorId ? NO_FEMALE_INSTRUCTOR : "Pick an instructor.", conflicts: [] };
  const scooters = (await db.select().from(vehicles).where(eq(vehicles.type, "two_wheeler")).orderBy(asc(vehicles.odometerKm))).filter((v) => isRunning(v, day));
  const ordered = [...scooters].sort((a, b) => Number(b.id === input.vehicleId) - Number(a.id === input.vehicleId));
  let last: Conflict[] = [];
  for (const instructorId of candidates) {
    for (const v of ordered) {
      const conflicts = await findConflicts({ startsAt: input.startsAt, durationMinutes: input.durationMinutes, instructorId, vehicleId: v.id, excludeLessonId: input.excludeLessonId });
      if (!conflicts.length) return { ok: true, vehicleId: v.id, instructorId };
      last = conflicts;
    }
  }
  if (!ordered.length) return { ok: false, error: "No scooter is running.", conflicts: [{ kind: "vehicle_unavailable" }] };
  // The conflict is the instructor's (or the hours) when every scooter reports it; otherwise no scooter is free then.
  const onlyInstructor = last.every((c) => c.kind !== "vehicle_busy");
  const female = !!input.wantsFemale && !input.instructorId;
  return { ok: false, error: female ? NO_FEMALE_INSTRUCTOR : onlyInstructor ? [...new Set(last.map((c) => conflictMessage[c.kind]))].join(" ") : "No running scooter is free at that time.", conflicts: last };
}

/**
 * A turn left a planned route (cancelled, no-show or moved away): later turns move up by its length, the learners whose time
 * changed are told, and a route left empty is cancelled. Active routes are left alone.
 */
export async function closeGap(routeId: string | null, removed: { id: string; startsAt: Date; durationMinutes: number }, now = new Date()) {
  if (!routeId) return;
  const db = await getDb();
  const [route] = await db.select().from(routes).where(eq(routes.id, routeId));
  if (!route || route.status !== "planned") return;
  const rows = await db
    .select({ l: lessons, studentId: enrollments.studentId })
    .from(lessons)
    .leftJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .where(and(eq(lessons.routeId, routeId), eq(lessons.status, "scheduled"), ne(lessons.id, removed.id), isNotNull(lessons.startsAt)));
  if (!rows.length) {
    await db.update(routes).set({ status: "cancelled" }).where(eq(routes.id, routeId));
    return;
  }
  const shift = removed.durationMinutes * 60_000;
  const later = rows.filter((r) => r.l.startsAt.getTime() > removed.startsAt.getTime()).sort((a, b) => a.l.startsAt.getTime() - b.l.startsAt.getTime());
  if (later.some((r) => r.l.startsAt.getTime() - shift < now.getTime())) return;
  for (const r of later) {
    const startsAt = new Date(r.l.startsAt.getTime() - shift);
    // Pulling a turn earlier must not land it on the same instructor or car at that time (turns before it have already moved).
    const clash = await findConflicts({ startsAt, durationMinutes: r.l.durationMinutes, instructorId: r.l.instructorId, vehicleId: r.l.vehicleId, excludeLessonId: r.l.id });
    if (clash.length) continue;
    await db.update(lessons).set({ startsAt, reminderSentAt: null }).where(eq(lessons.id, r.l.id));
    const body = `A lesson on your route was cancelled, so your turn now starts at ${formatTime(startsAt)} on ${ymd(startsAt)} (was ${formatTime(r.l.startsAt)}).`;
    if (r.studentId) await notify(r.studentId, { kind: "lesson_moved", title: "Your lesson time changed", body, href: "/student" });
    await notify(r.l.instructorId, { kind: "lesson_moved", title: "Route times changed", body, href: "/instructor" });
  }
}
