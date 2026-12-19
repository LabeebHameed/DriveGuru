import "server-only";
import { and, eq, gte, inArray, isNull, ne } from "drizzle-orm";
import { getDb } from "@/db/client";
import { enrollments, instructorLeave, leads, lessons, routes, users, vehicleAssignments, vehicles } from "@/db/schema";
import { notify } from "@/server/notify";
import { findConflicts } from "../scheduling/conflicts";
import { blockingConflicts } from "../scheduling/instructor-rules";
import { ymd, type Shift } from "../scheduling/rules";
import { ensureRoute, startOfDay } from "./routes";
import { isRunning } from "./running";
import { shiftBounds } from "./shift";
import { planReroute, type Busy, type PlanInstructor, type PlanLesson, type PlanRoute, type PlanVehicle, type RerouteInput, type ReroutePlan } from "./reroute-plan";

export type RerouteResult = {
  /** Routes whose learners were moved (to a spare car or split) and then cancelled. */
  routesMoved: number;
  /** Lessons now on another car (or scooter). */
  lessonsMoved: number;
  /** Lessons nobody could take: flagged `needs_rebooking`. */
  needsRebooking: number;
  /** Active routes on the broken car left alone for the admin. */
  activeLeft: number;
};

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const asLabel = (date: string, today: string) => (date === today ? "today" : `on ${date}`);

/**
 * A vehicle stopped running (breakdown, service, retired, papers): move what is planned on it from `from` onward.
 * A car's routes go whole to a spare car, else the learners are split into other routes with a free seat, else the
 * lesson needs a new slot. A scooter's classes go to a spare scooter at the same time, else need a new slot.
 * Learners, instructors and admins are notified. Planning is `planReroute` (pure); this loads, applies and announces.
 */
export async function rerouteVehicle(vehicleId: string, from = new Date()): Promise<RerouteResult> {
  const db = await getDb();
  const [vehicle] = await db.select().from(vehicles).where(eq(vehicles.id, vehicleId));
  const empty: RerouteResult = { routesMoved: 0, lessonsMoved: 0, needsRebooking: 0, activeLeft: 0 };
  if (!vehicle) return empty;
  const today = ymd(from);
  const dayStart = startOfDay(from);

  // Everything scheduled from today on.
  const rows = await db
    .select({ l: lessons, studentId: enrollments.studentId, wantsFemale: enrollments.wantsFemaleInstructor, leadWantsFemale: leads.wantsFemaleInstructor })
    .from(lessons)
    .leftJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .leftJoin(leads, eq(leads.id, lessons.leadId))
    .where(and(gte(lessons.startsAt, dayStart), ne(lessons.status, "cancelled")));
  const toLesson = (r: (typeof rows)[number]): PlanLesson => ({
    id: r.l.id,
    startsAt: r.l.startsAt,
    durationMinutes: r.l.durationMinutes,
    instructorId: r.l.instructorId,
    learnerId: r.studentId,
    wantsFemale: !!(r.wantsFemale ?? r.leadWantsFemale),
    pickup: r.l.pickupLat != null && r.l.pickupLng != null ? { lat: r.l.pickupLat, lng: r.l.pickupLng } : null,
  });
  const busy: Busy[] = rows.map((r) => ({
    lessonId: r.l.id,
    instructorId: r.l.instructorId,
    vehicleId: r.l.vehicleId,
    learnerId: r.studentId,
    from: r.l.startsAt,
    to: new Date(r.l.startsAt.getTime() + r.l.durationMinutes * 60_000),
  }));

  const routeRows = await db
    .select()
    .from(routes)
    .where(and(gte(routes.date, today), inArray(routes.status, ["planned", "active"])));
  const planRoutes: PlanRoute[] = routeRows
    .filter((r) => shiftBounds(new Date(`${r.date}T12:00:00`), r.shift).to > from)
    .map((r) => {
      const mine = rows.filter((x) => x.l.routeId === r.id && x.l.status === "scheduled" && (r.vehicleId !== vehicleId || x.l.stopStatus === "pending" || x.l.stopStatus === "en_route"));
      return {
        id: r.id,
        vehicleId: r.vehicleId,
        date: r.date,
        shift: r.shift,
        status: r.status as "planned" | "active",
        instructorId: mine[0]?.l.instructorId ?? r.plannedInstructorId,
        lessons: mine.map(toLesson),
      };
    });

  const fleet = await db.select().from(vehicles);
  const open = await db.select({ vehicleId: vehicleAssignments.vehicleId }).from(vehicleAssignments).where(isNull(vehicleAssignments.endedAt));
  const out = new Set(open.map((o) => o.vehicleId));
  const planVehicles: PlanVehicle[] = fleet.map((v) => ({ id: v.id, type: v.type, odometerKm: v.odometerKm, running: v.id !== vehicleId && isRunning(v, today), checkedOut: out.has(v.id) }));

  // The cars each instructor takes out most often.
  const history = await db.select({ vehicleId: vehicleAssignments.vehicleId, instructorId: vehicleAssignments.instructorId }).from(vehicleAssignments);
  const tally = new Map<string, Map<string, number>>();
  for (const h of history) {
    const m = tally.get(h.instructorId) ?? new Map<string, number>();
    m.set(h.vehicleId, (m.get(h.vehicleId) ?? 0) + 1);
    tally.set(h.instructorId, m);
  }
  const usualCars = Object.fromEntries([...tally].map(([i, m]) => [i, [...m].sort((a, b) => b[1] - a[1]).map(([v]) => v)]));

  const scooterLessons =
    vehicle.type === "two_wheeler"
      ? rows.filter((r) => r.l.vehicleId === vehicleId && r.l.status === "scheduled" && r.l.startsAt >= from).map(toLesson)
      : undefined;

  // Who may take a turn over: gender, shift and leave.
  const people = await db.select({ id: users.id, gender: users.gender, shift: users.shift }).from(users).where(and(eq(users.role, "instructor"), eq(users.active, true)));
  const leaveRows = await db.select({ instructorId: instructorLeave.instructorId, from: instructorLeave.fromDate, to: instructorLeave.toDate }).from(instructorLeave).where(gte(instructorLeave.toDate, today));
  const instructors: Record<string, PlanInstructor> = Object.fromEntries(
    people.map((p) => [p.id, { female: p.gender === "female", shift: p.shift as Shift | null, leave: leaveRows.filter((l) => l.instructorId === p.id).map((l) => ({ from: l.from, to: l.to })) }]),
  );

  const input: RerouteInput = { vehicleId, vehicleType: vehicle.type, from, routes: planRoutes, scooterLessons, vehicles: planVehicles, busy, instructors, usualCars };
  const plan = planReroute(input);
  return applyReroute(plan, { vehicle, from, today });
}

/**
 * The shared conflict rule has the last word: a move the planner chose that would still double-book an instructor or car
 * (or put a new instructor on leave / off shift) is not written. The lesson is flagged for rebooking instead.
 */
async function guardPlan(plan: ReroutePlan): Promise<ReroutePlan> {
  const db = await getDb();
  const ids = plan.moves.map((m) => m.lessonId);
  const current = ids.length ? await db.select().from(lessons).where(inArray(lessons.id, ids)) : [];
  const byId = new Map(current.map((l) => [l.id, l]));
  // Lessons this plan has not applied yet: their old rows are about to change, so they are no clash.
  const pending = new Set([...ids, ...plan.rebook.map((r) => r.lessonId)]);
  const moves: ReroutePlan["moves"] = [];
  const rebook = [...plan.rebook];
  for (const m of plan.moves) {
    const lesson = byId.get(m.lessonId);
    if (!lesson) continue;
    const instructorId = m.instructorId ?? lesson.instructorId;
    const conflicts = await findConflicts({ startsAt: m.startsAt, durationMinutes: lesson.durationMinutes, instructorId, vehicleId: m.vehicleId, excludeLessonId: lesson.id });
    if (blockingConflicts(conflicts, { instructorChanged: instructorId !== lesson.instructorId, pendingLessonIds: pending }).length) {
      rebook.push({ lessonId: lesson.id, fromRouteId: m.fromRouteId });
      continue;
    }
    moves.push(m);
    pending.delete(m.lessonId);
    // Written now so the next move is checked against it (applyReroute sets the route fields afterwards).
    await db.update(lessons).set({ vehicleId: m.vehicleId, startsAt: m.startsAt, ...(m.instructorId ? { instructorId: m.instructorId } : {}) }).where(eq(lessons.id, lesson.id));
  }
  const used = new Set(moves.map((m) => m.toNewRoute).filter(Boolean));
  return { ...plan, moves, rebook, newRoutes: plan.newRoutes.filter((n) => used.has(n.key)) };
}

async function applyReroute(rawPlan: ReroutePlan, ctx: { vehicle: typeof vehicles.$inferSelect; from: Date; today: string }): Promise<RerouteResult> {
  const db = await getDb();
  const plan = await guardPlan(rawPlan);
  const result: RerouteResult = { routesMoved: 0, lessonsMoved: 0, needsRebooking: 0, activeLeft: plan.skipped.length };

  // Routes first: the spare cars' rows (a cancelled row of the same car, date and shift is reused).
  const newId = new Map<string, string>();
  for (const n of plan.newRoutes) {
    const row = await ensureRoute({ vehicleId: n.vehicleId, date: n.date, shift: n.shift, plannedInstructorId: n.plannedInstructorId });
    newId.set(n.key, row.id);
  }
  const routeIdOf = (m: { toRouteId?: string; toNewRoute?: string }) => m.toRouteId ?? newId.get(m.toNewRoute!) ?? null;

  for (const m of plan.moves) {
    const toRoute = routeIdOf(m);
    await db
      .update(lessons)
      .set({
        vehicleId: m.vehicleId,
        routeId: toRoute,
        movedFromRouteId: m.fromRouteId,
        startsAt: m.startsAt,
        ...(m.instructorId ? { instructorId: m.instructorId } : {}),
        // A turn added to the end of a route goes last even when the admin ordered that route by hand.
        ...(m.toRouteId ? { routeOrder: null } : {}),
        needsRebooking: false,
      })
      .where(eq(lessons.id, m.lessonId));
  }
  for (const r of plan.rebook) {
    await db.update(lessons).set({ routeId: null, movedFromRouteId: r.fromRouteId, vehicleId: null, needsRebooking: true }).where(eq(lessons.id, r.lessonId));
  }
  if (plan.cancelRoutes.length) await db.update(routes).set({ status: "cancelled" }).where(inArray(routes.id, plan.cancelRoutes));
  result.routesMoved = plan.cancelRoutes.length;
  result.lessonsMoved = plan.moves.length;
  result.needsRebooking = plan.rebook.length;

  await announce(plan, ctx);
  return result;
}

async function announce(
  plan: ReroutePlan,
  ctx: { vehicle: typeof vehicles.$inferSelect; today: string },
) {
  const db = await getDb();
  const { vehicle, today } = ctx;
  const ids = [...plan.moves.map((m) => m.lessonId), ...plan.rebook.map((r) => r.lessonId)];
  const admins = (await db.select({ id: users.id }).from(users).where(eq(users.role, "admin"))).map((a) => a.id);
  const adminHref = "/admin/routes";

  if (ids.length) {
    const info = await db
      .select({ l: lessons, studentId: enrollments.studentId })
      .from(lessons)
      .leftJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
      .where(inArray(lessons.id, ids));
    const lessonOf = new Map(info.map((i) => [i.l.id, i]));
    const cars = new Map((await db.select().from(vehicles)).map((v) => [v.id, v]));
    const scooter = vehicle.type === "two_wheeler";

    for (const m of plan.moves) {
      const row = lessonOf.get(m.lessonId);
      const to = cars.get(m.vehicleId);
      if (!row?.studentId || !to) continue;
      const date = ymd(m.startsAt);
      if (scooter) {
        await notify(row.studentId, {
          kind: "lesson_moved",
          title: `Your scooter class is now on ${to.name} – ${to.regNumber}`,
          body: `${vehicle.name} is off the road. Your class ${asLabel(date, today)} at ${hhmm(m.startsAt)} is unchanged.`,
          href: "/student",
        });
      } else {
        const when = m.pickupAt ? `, pickup ~${hhmm(m.pickupAt)}` : "";
        await notify(row.studentId, {
          kind: "lesson_moved",
          title: `Your car ${asLabel(date, today)} is now ${to.name} – ${to.regNumber}${when}`,
          body: `${vehicle.name} is off the road. Your drive turn ${asLabel(date, today)} is at ${hhmm(m.startsAt)}.`,
          href: "/student",
        });
      }
    }
    for (const r of plan.rebook) {
      const row = lessonOf.get(r.lessonId);
      if (!row?.studentId) continue;
      await notify(row.studentId, {
        kind: "lesson_moved",
        title: "Your lesson needs a new slot",
        body: `${vehicle.name} is off the road and no other ${scooter ? "scooter" : "car"} is free at ${hhmm(row.l.startsAt)} on ${ymd(row.l.startsAt)}. The school will call you to pick a new time.`,
        href: "/student",
      });
    }

    // Instructors of every changed route (or class).
    const wholeMoved = new Set(plan.newRoutes.map((n) => n.plannedInstructorId));
    const byInstructor = new Map<string, string[]>();
    for (const m of plan.moves) {
      const row = lessonOf.get(m.lessonId);
      const who = row?.l.instructorId;
      // An instructor whose whole route moved gets the one message below.
      if (!who || wholeMoved.has(who)) continue;
      const to = cars.get(m.vehicleId);
      byInstructor.set(who, [...(byInstructor.get(who) ?? []), `${hhmm(m.startsAt)} on ${to?.name ?? "another vehicle"}`]);
    }
    for (const [who, list] of byInstructor) {
      await notify(who, {
        kind: "lesson_moved",
        title: scooter ? "A scooter class moved to another scooter" : "Your route changed",
        body: `${vehicle.name} is off the road. Now: ${list.join("; ")}. Scan the car's QR to take the route.`,
        href: "/instructor",
      });
    }
  }
  // Instructors planned on a route that moved whole, even when no turn changed instructor.
  for (const n of plan.newRoutes) {
    if (n.plannedInstructorId) {
      const car = (await db.select().from(vehicles).where(eq(vehicles.id, n.vehicleId)))[0];
      await notify(n.plannedInstructorId, {
        kind: "lesson_moved",
        title: `Your route ${asLabel(n.date, today)} is now on ${car?.name ?? "another car"} – ${car?.regNumber ?? ""}`,
        body: `${vehicle.name} is off the road. Scan ${car?.name ?? "the new car"}'s QR to take the route (${n.shift} shift).`,
        href: "/instructor",
      });
    }
  }

  const parts: string[] = [];
  if (plan.cancelRoutes.length) parts.push(`${plan.moves.length} learner(s) moved off ${plan.cancelRoutes.length} route(s)`);
  else if (plan.moves.length) parts.push(`${plan.moves.length} class(es) moved to another scooter`);
  if (plan.rebook.length) parts.push(`${plan.rebook.length} lesson(s) need a new slot`);
  if (plan.skipped.length) parts.push(`${plan.skipped.length} active route(s) left for you (learners may be on board)`);
  if (parts.length) {
    await notify(admins, { kind: "breakdown", title: `${vehicle.name} is off the road: re-planned`, body: parts.join("; "), href: adminHref });
  }
}
