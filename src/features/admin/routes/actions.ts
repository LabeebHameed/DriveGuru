"use server";

import { and, eq, inArray, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { lessons, routes, users, vehicles } from "@/db/schema";
import { requireRole } from "@/server/auth/session";
import { rerouteVehicle } from "@/server/routing/reroute";
import { groupRoutes, loadDayStops, loadRouteRows } from "@/server/routing/routes";
import { notRunningReason } from "@/server/routing/running";
import { findConflicts } from "@/server/scheduling/conflicts";
import { parseYmd } from "@/server/scheduling/slot-grid";
import { moveInOrder } from "./order";

const ymdField = z.string().refine((s) => parseYmd(s) !== null);
const move = z.object({ lessonId: z.uuid(), date: ymdField, direction: z.enum(["up", "down"]) });
const reset = z.object({ routeId: z.uuid(), date: ymdField });
const setCar = reset.extend({ vehicleId: z.uuid() });
const setInstructor = reset.extend({ instructorId: z.uuid() });
const replan = z.object({ vehicleId: z.uuid(), date: ymdField });

const raw = (f: FormData) => Object.fromEntries([...f.entries()].map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]));

const refresh = (date: string, error?: string): never => {
  revalidatePath("/admin/routes");
  revalidatePath("/admin/schedule");
  redirect(`/admin/routes?date=${date}${error ? `&error=${encodeURIComponent(error)}` : ""}`);
};

async function routeStops(date: string, match: (r: { route: { id: string }; stops: { id: string }[] }) => boolean) {
  const day = parseYmd(date)!;
  return groupRoutes(await loadDayStops(day), await loadRouteRows(day)).find(match) ?? null;
}

/** Move a stop one place up or down. Writes route_order for every stop of the route so the order is explicit. */
export async function moveStopAction(formData: FormData): Promise<void> {
  await requireRole("admin");
  const p = move.safeParse(raw(formData));
  if (!p.success) return;
  const route = await routeStops(p.data.date, (r) => r.stops.some((s) => s.id === p.data.lessonId));
  if (!route) return refresh(p.data.date);
  const next = moveInOrder(route.stops.map((s) => s.id), p.data.lessonId, p.data.direction);
  const db = await getDb();
  await Promise.all(next.map((id, i) => db.update(lessons).set({ routeOrder: i + 1 }).where(eq(lessons.id, id))));
  refresh(p.data.date);
}

/** Back to time order: clears the admin's route_order on the route. */
export async function resetOrderAction(formData: FormData): Promise<void> {
  await requireRole("admin");
  const p = reset.safeParse(raw(formData));
  if (!p.success) return;
  const route = await routeStops(p.data.date, (r) => r.route.id === p.data.routeId);
  if (route) {
    const db = await getDb();
    await db.update(lessons).set({ routeOrder: null }).where(inArray(lessons.id, route.stops.map((s) => s.id)));
  }
  refresh(p.data.date);
}

/** Change the car of a route: the route and every scheduled lesson on it move to the chosen car (it must be running and free that shift). */
export async function setRouteCarAction(formData: FormData): Promise<void> {
  await requireRole("admin");
  const p = setCar.safeParse(raw(formData));
  if (!p.success) return;
  const db = await getDb();
  const [route] = await db.select().from(routes).where(eq(routes.id, p.data.routeId));
  const [car] = await db.select().from(vehicles).where(eq(vehicles.id, p.data.vehicleId));
  if (!route || !car) return refresh(p.data.date, "Route or vehicle not found.");
  if (car.id === route.vehicleId) return refresh(p.data.date);
  const reason = notRunningReason(car, route.date);
  if (reason) return refresh(p.data.date, `${car.name} is not running (${reason}).`);
  if (car.type !== "car") return refresh(p.data.date, `${car.name} is a scooter; routes use cars.`);
  const [clash] = await db
    .select({ id: routes.id })
    .from(routes)
    .where(and(eq(routes.vehicleId, car.id), eq(routes.date, route.date), eq(routes.shift, route.shift), ne(routes.status, "cancelled")));
  if (clash) return refresh(p.data.date, `${car.name} already has a route in this shift.`);

  const mine = (await loadDayStops(parseYmd(p.data.date)!)).filter((s) => s.routeId === route.id && s.status === "scheduled");
  for (const s of mine) {
    const conflicts = (await findConflicts({ startsAt: s.startsAt, durationMinutes: s.durationMinutes, instructorId: s.instructorId, vehicleId: car.id, excludeLessonId: s.id })).filter(
      (c) => c.kind === "vehicle_busy",
    );
    if (conflicts.length) return refresh(p.data.date, `${car.name} is already booked at the time of ${s.studentName}'s lesson.`);
  }
  const [parked] = await db
    .select()
    .from(routes)
    .where(and(eq(routes.vehicleId, car.id), eq(routes.date, route.date), eq(routes.shift, route.shift), eq(routes.status, "cancelled")));
  if (parked) {
    // The car's row from an earlier re-plan is reused (one row per car, date and shift); this route is cancelled and its lessons follow.
    await db.update(routes).set({ status: route.status, plannedInstructorId: route.plannedInstructorId }).where(eq(routes.id, parked.id));
    await db.update(lessons).set({ routeId: parked.id, movedFromRouteId: route.id }).where(eq(lessons.routeId, route.id));
    await db.update(routes).set({ status: "cancelled" }).where(eq(routes.id, route.id));
  } else {
    await db.update(routes).set({ vehicleId: car.id }).where(eq(routes.id, route.id));
  }
  if (mine.length) await db.update(lessons).set({ vehicleId: car.id }).where(inArray(lessons.id, mine.map((s) => s.id)));
  refresh(p.data.date);
}

/** Give a route another instructor (usually because the planned one is on leave): the route and its scheduled turns follow. */
export async function setRouteInstructorAction(formData: FormData): Promise<void> {
  await requireRole("admin");
  const p = setInstructor.safeParse(raw(formData));
  if (!p.success) return;
  const db = await getDb();
  const [route] = await db.select().from(routes).where(eq(routes.id, p.data.routeId));
  const [who] = await db.select({ role: users.role, active: users.active, name: users.name }).from(users).where(eq(users.id, p.data.instructorId));
  if (!route || !who || who.role !== "instructor" || !who.active) return refresh(p.data.date, "Route or instructor not found.");
  const mine = (await loadDayStops(parseYmd(p.data.date)!)).filter((s) => s.routeId === route.id && s.status === "scheduled");
  for (const s of mine) {
    const conflicts = await findConflicts({ startsAt: s.startsAt, durationMinutes: s.durationMinutes, instructorId: p.data.instructorId, vehicleId: null, excludeLessonId: s.id });
    if (conflicts.length) return refresh(p.data.date, `${who.name} cannot take ${s.studentName}'s turn at that time.`);
  }
  await db.update(routes).set({ plannedInstructorId: p.data.instructorId }).where(eq(routes.id, route.id));
  if (mine.length) await db.update(lessons).set({ instructorId: p.data.instructorId }).where(inArray(lessons.id, mine.map((s) => s.id)));
  refresh(p.data.date);
}

/** "Re-plan": move what is planned on a vehicle that is not running onto other vehicles (see `rerouteVehicle`). */
export async function replanAction(formData: FormData): Promise<void> {
  await requireRole("admin");
  const p = replan.safeParse(raw(formData));
  if (!p.success) return;
  const day = parseYmd(p.data.date)!;
  const res = await rerouteVehicle(p.data.vehicleId, new Date(Math.max(day.getTime(), Date.now())));
  const msg = `Re-planned: ${res.lessonsMoved} moved, ${res.needsRebooking} need a new slot${res.activeLeft ? `, ${res.activeLeft} active route(s) left for you` : ""}.`;
  refresh(p.data.date, msg);
}
