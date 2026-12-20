"use server";

import { and, eq, gte, lt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { breakdowns, enrollments, fines, fuelLogs, lessons, users, vehicleServices, vehicles } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { notify } from "@/server/notify";
import { rotateQrSecret } from "@/server/routing/fleet";
import { rerouteVehicle } from "@/server/routing/reroute";
import { isRunning } from "@/server/routing/running";
import { newQrSecret } from "@/server/routing/qr";
import { ymd } from "@/server/scheduling/rules";
import { reportBreakdown } from "./breakdown";
import { traceFine } from "./fines";
import { dueItems, REMINDER_DAYS } from "./papers";

async function requireAdmin() {
  const s = await getSession();
  if (!s || s.role !== "admin") redirect("/login");
  return s;
}

/** Back to a page with a message in the query string (actions return nothing to the form). */
function back(path: string, params: Record<string, string | number>): never {
  revalidatePath("/admin/vehicles");
  revalidatePath(path.split("?")[0]!);
  redirect(`${path}?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}`);
}

const ymdStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optYmd = z.preprocess((v) => (v === "" || v == null ? null : v), ymdStr.nullable());
const optInt = z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().min(0).nullable());
const int = z.coerce.number().int().min(0);
const optUuid = z.preprocess((v) => (v === "" || v == null ? null : v), z.string().uuid().nullable());
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const raw = (f: FormData) => Object.fromEntries([...f.entries()].map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]));

const papers = {
  insuranceExpiresOn: optYmd,
  pucExpiresOn: optYmd,
  fitnessExpiresOn: optYmd,
  nextServiceDueOn: optYmd,
};

const newVehicle = z.object({
  name: z.string().min(1),
  regNumber: z.string().min(3),
  type: z.enum(["two_wheeler", "car"]),
  dualControl: z.preprocess((v) => v === "on", z.boolean()),
  odometerKm: z.coerce.number().int().min(0).default(0),
  contactUserId: optUuid,
  ...papers,
});

export async function addVehicle(formData: FormData) {
  await requireAdmin();
  const parsed = newVehicle.safeParse(raw(formData));
  if (!parsed.success) return { error: "Check the vehicle name, registration and type." };
  const db = await getDb();
  const reg = parsed.data.regNumber.toUpperCase();
  const [dupe] = await db.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.regNumber, reg)).limit(1);
  if (dupe) return { error: `Registration ${reg} already exists.` };
  const [row] = await db.insert(vehicles).values({ ...parsed.data, regNumber: reg, qrSecret: newQrSecret() }).returning({ id: vehicles.id });
  redirect(`/admin/vehicles/${row!.id}`);
}

const updateVehicleSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  status: z.enum(["available", "in_service", "breakdown", "retired"]),
  dualControl: z.preprocess((v) => v === "on", z.boolean()),
  odometerKm: int,
  contactUserId: optUuid,
  ...papers,
});

export async function updateVehicle(formData: FormData) {
  await requireAdmin();
  const parsed = updateVehicleSchema.safeParse(raw(formData));
  if (!parsed.success) return { error: "Check the vehicle details." };
  const { id: vid, ...rest } = parsed.data;
  const db = await getDb();
  await db.update(vehicles).set(rest).where(eq(vehicles.id, vid));
  // A vehicle that is no longer running (status or papers) hands its routes and classes to others.
  const [now] = await db.select().from(vehicles).where(eq(vehicles.id, vid));
  if (now && !isRunning(now, ymd(new Date()))) {
    await rerouteVehicle(vid, new Date());
    revalidatePath("/admin/routes");
  }
  const list = str(formData, "back");
  back(`/admin/vehicles/${vid}`, { saved: 1, ...(list.startsWith("/admin/vehicles?") && { back: list }) });
}

const serviceSchema = z.object({
  vehicleId: z.string().uuid(),
  servicedOn: ymdStr,
  costInr: int,
  odometerKm: optInt,
  notes: z.string().optional(),
  nextServiceDueOn: optYmd,
});

export async function logService(formData: FormData) {
  await requireAdmin();
  const parsed = serviceSchema.safeParse(raw(formData));
  const id = str(formData, "vehicleId");
  if (!parsed.success) back(`/admin/vehicles/${id}`, { error: "Check the service date and cost." });
  const { nextServiceDueOn, ...row } = parsed.data;
  const db = await getDb();
  await db.insert(vehicleServices).values({ ...row, notes: row.notes || null });
  const patch: Partial<typeof vehicles.$inferInsert> = {};
  if (nextServiceDueOn) patch.nextServiceDueOn = nextServiceDueOn;
  if (row.odometerKm != null) patch.odometerKm = row.odometerKm;
  if (Object.keys(patch).length) await db.update(vehicles).set(patch).where(eq(vehicles.id, row.vehicleId));
  back(`/admin/vehicles/${row.vehicleId}`, { saved: 1 });
}

const fuelSchema = z.object({
  vehicleId: z.string().uuid(),
  filledOn: ymdStr,
  litres: int,
  costInr: int,
  odometerKm: optInt,
});

export async function logFuel(formData: FormData) {
  await requireAdmin();
  const parsed = fuelSchema.safeParse(raw(formData));
  const id = str(formData, "vehicleId");
  if (!parsed.success) back(`/admin/vehicles/${id}`, { error: "Check the fuel entry (date, litres, cost)." });
  const db = await getDb();
  await db.insert(fuelLogs).values(parsed.data);
  if (parsed.data.odometerKm != null) await db.update(vehicles).set({ odometerKm: parsed.data.odometerKm }).where(eq(vehicles.id, parsed.data.vehicleId));
  back(`/admin/vehicles/${parsed.data.vehicleId}`, { saved: 1 });
}

export async function reportBreakdownAction(formData: FormData) {
  const session = await requireAdmin();
  const parsed = z.object({ vehicleId: z.string().uuid(), description: z.string().min(2) }).safeParse(raw(formData));
  const id = str(formData, "vehicleId");
  if (!parsed.success) back(`/admin/vehicles/${id}`, { error: "Describe what went wrong." });
  const res = await reportBreakdown({ ...parsed.data, reportedById: session.sub ?? null });
  revalidatePath("/admin/schedule");
  back(`/admin/vehicles/${parsed.data.vehicleId}`, { moved: res.moved, unresolved: res.unresolved });
}

export async function resolveBreakdown(formData: FormData) {
  await requireAdmin();
  const parsed = z.object({ breakdownId: z.string().uuid(), vehicleId: z.string().uuid(), repairCostInr: int }).safeParse(raw(formData));
  const id = str(formData, "vehicleId");
  if (!parsed.success) back(`/admin/vehicles/${id}`, { error: "Enter the repair cost." });
  const db = await getDb();
  await db.update(breakdowns).set({ repairCostInr: parsed.data.repairCostInr, resolvedAt: new Date() }).where(eq(breakdowns.id, parsed.data.breakdownId));
  await db.update(vehicles).set({ status: "available" }).where(eq(vehicles.id, parsed.data.vehicleId));
  back(`/admin/vehicles/${parsed.data.vehicleId}`, { saved: 1 });
}

const fineSchema = z.object({
  vehicleId: z.string().uuid(),
  occurredAt: z.string().min(1).transform((s) => new Date(s)).refine((d) => !Number.isNaN(d.getTime())),
  amountInr: int,
  reason: z.string().min(2),
});

export async function addFine(formData: FormData) {
  await requireAdmin();
  const parsed = fineSchema.safeParse(raw(formData));
  const fallback = String(formData.get("returnTo") || "/admin/vehicles");
  const returnTo = fallback.startsWith("/admin/vehicles") ? fallback : "/admin/vehicles";
  if (!parsed.success) back(returnTo, { error: "Check the fine (vehicle, date and time, amount, reason)." });
  const { vehicleId, occurredAt } = parsed.data;
  const db = await getDb();
  const around = await db
    .select({
      id: lessons.id,
      vehicleId: lessons.vehicleId,
      instructorId: lessons.instructorId,
      studentId: enrollments.studentId,
      startsAt: lessons.startsAt,
      durationMinutes: lessons.durationMinutes,
      driveStartedAt: lessons.driveStartedAt,
      driveEndedAt: lessons.driveEndedAt,
      status: lessons.status,
    })
    .from(lessons)
    .leftJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .where(and(eq(lessons.vehicleId, vehicleId), gte(lessons.startsAt, new Date(occurredAt.getTime() - 86_400_000)), lt(lessons.startsAt, new Date(occurredAt.getTime() + 86_400_000))));
  const trace = traceFine(vehicleId, occurredAt, around);
  await db.insert(fines).values({ ...parsed.data, lessonId: trace?.lessonId ?? null, instructorId: trace?.instructorId ?? null, studentId: trace?.studentId ?? null });
  back(returnTo, { fine: trace ? "traced" : "untraced" });
}

export async function setFineStatus(formData: FormData) {
  await requireAdmin();
  const parsed = z.object({ fineId: z.string().uuid(), status: z.enum(["unpaid", "paid", "recovered"]) }).safeParse(raw(formData));
  const returnTo = String(formData.get("returnTo") || "/admin/vehicles");
  const safe = returnTo.startsWith("/admin/vehicles") ? returnTo : "/admin/vehicles";
  if (!parsed.success) back(safe, { error: "Could not update the fine." });
  const db = await getDb();
  await db.update(fines).set({ status: parsed.data.status }).where(eq(fines.id, parsed.data.fineId));
  back(safe, { saved: 1 });
}

/** Tell admins about every paper or service due within 7 days (or already overdue). */
export async function sendDueReminders() {
  await requireAdmin();
  const db = await getDb();
  const [vs, admins] = await Promise.all([
    db.select().from(vehicles),
    db.select({ id: users.id }).from(users).where(and(eq(users.role, "admin"), eq(users.active, true))),
  ]);
  const items = dueItems(vs.filter((v) => v.status !== "retired"), ymd(new Date()), REMINDER_DAYS);
  const adminIds = admins.map((a) => a.id);
  for (const i of items) {
    await notify(adminIds, {
      kind: "vehicle_due",
      title: `${i.vehicle}: ${i.label} ${i.days < 0 ? `overdue by ${-i.days} day(s)` : i.days === 0 ? "due today" : `due in ${i.days} day(s)`}`,
      body: `${i.label} date is ${i.date}.`,
      href: `/admin/vehicles/${i.vehicleId}`,
    });
  }
  back("/admin/vehicles", { reminded: items.length });
}

/** New QR secret: every printed sticker for this car stops working until the new one is printed. */
export async function rotateQrAction(formData: FormData) {
  await requireAdmin();
  const parsed = z.object({ vehicleId: z.string().uuid() }).safeParse(raw(formData));
  if (!parsed.success) back("/admin/vehicles", { error: "Vehicle not found." });
  await rotateQrSecret(parsed.data.vehicleId);
  back(`/admin/vehicles/${parsed.data.vehicleId}`, { qr: "rotated" });
}
