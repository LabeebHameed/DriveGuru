import "server-only";
import { and, asc, desc, eq, gte, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { breakdowns, enrollments, fines, fuelLogs, lessons, users, vehicleServices, vehicles } from "@/db/schema";
import { ymd } from "@/server/scheduling/rules";
import { costPerKm, dueItems, rankBreakdowns } from "./papers";

const DAY = 86_400_000;

export async function getFleetOverview() {
  const db = await getDb();
  const now = new Date();
  const today = ymd(now);
  const monthStart = `${today.slice(0, 7)}-01`;
  const monthStartDate = new Date(now.getFullYear(), now.getMonth(), 1);

  const [vs, fuel, services, bds, fineRows, bookings] = await Promise.all([
    db.select().from(vehicles).orderBy(asc(vehicles.name)),
    db.select().from(fuelLogs).where(gte(fuelLogs.filledOn, monthStart)),
    db.select().from(vehicleServices).where(gte(vehicleServices.servicedOn, monthStart)),
    db.select().from(breakdowns).where(gte(breakdowns.reportedAt, new Date(now.getTime() - 180 * DAY))),
    db.select().from(fines).orderBy(desc(fines.occurredAt)).limit(50),
    db.select({ id: lessons.id, vehicleId: lessons.vehicleId, startsAt: lessons.startsAt, duration: lessons.durationMinutes })
      .from(lessons).where(and(eq(lessons.status, "scheduled"), gte(lessons.startsAt, new Date(now.getFullYear(),now.getMonth(),now.getDate()))))
      .orderBy(asc(lessons.startsAt)),
  ]);

  const sum = <T,>(rows: T[], by: (r: T) => number) => rows.reduce((s, r) => s + by(r), 0);
  const cost = new Map<string, { fuel: number; service: number; repair: number; breakdowns90: number }>();
  const slot = (id: string) => {
    let c = cost.get(id);
    if (!c) cost.set(id, (c = { fuel: 0, service: 0, repair: 0, breakdowns90: 0 }));
    return c;
  };
  for (const f of fuel) slot(f.vehicleId).fuel += f.costInr;
  for (const s of services) slot(s.vehicleId).service += s.costInr;
  for (const b of bds) {
    if ((b.resolvedAt ?? b.reportedAt) >= monthStartDate) slot(b.vehicleId).repair += b.repairCostInr ?? 0;
    if (b.reportedAt >= new Date(now.getTime() - 90 * DAY)) slot(b.vehicleId).breakdowns90 += 1;
  }

  const names = new Map(vs.map((v) => [v.id, v.name]));
  const ranking = rankBreakdowns(bds).map((r) => ({ ...r, vehicle: names.get(r.vehicleId) ?? "Unknown" }));
  const monthTotal = sum(fuel, (r) => r.costInr) + sum(services, (r) => r.costInr) + sum([...cost.values()], (c) => c.repair);

  // Fines: names for the people involved.
  const people = [...new Set(fineRows.flatMap((f) => [f.instructorId, f.studentId]).filter((x): x is string => !!x))];
  const peopleRows = people.length ? await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, people)) : [];
  const personName = new Map(peopleRows.map((p) => [p.id, p.name]));

  return {
    today,
    vehicles: vs.map((v) => ({ ...v,
      booking: bookings.find(l => l.vehicleId === v.id && +l.startsAt + l.duration * 60000 > +now),
      cost: cost.get(v.id) ?? { fuel: 0, service: 0, repair: 0, breakdowns90: 0 } })),
    due: dueItems(vs.filter((v) => v.status !== "retired"), today),
    ranking,
    monthTotal,
    fines: fineRows.map((f) => ({
      ...f,
      vehicle: names.get(f.vehicleId) ?? "Unknown",
      instructor: f.instructorId ? (personName.get(f.instructorId) ?? null) : null,
      student: f.studentId ? (personName.get(f.studentId) ?? null) : null,
    })),
  };
}

export async function getVehicleDetail(id: string) {
  const db = await getDb();
  const [vehicle] = await db.select().from(vehicles).where(eq(vehicles.id, id)).limit(1);
  if (!vehicle) return null;

  const [services, fuel, bds, fineRows, staff, upcoming] = await Promise.all([
    db.select().from(vehicleServices).where(eq(vehicleServices.vehicleId, id)).orderBy(desc(vehicleServices.servicedOn)).limit(20),
    db.select().from(fuelLogs).where(eq(fuelLogs.vehicleId, id)).orderBy(desc(fuelLogs.filledOn)).limit(20),
    db.select().from(breakdowns).where(eq(breakdowns.vehicleId, id)).orderBy(desc(breakdowns.reportedAt)).limit(20),
    db.select().from(fines).where(eq(fines.vehicleId, id)).orderBy(desc(fines.occurredAt)),
    db.select({ id: users.id, name: users.name, role: users.role }).from(users).where(and(eq(users.active, true), inArray(users.role, ["admin", "instructor"]))).orderBy(asc(users.name)),
    db
      .select({ id: lessons.id, startsAt: lessons.startsAt, durationMinutes: lessons.durationMinutes, kind: lessons.kind, instructor: users.name, studentId: enrollments.studentId })
      .from(lessons)
      .innerJoin(users, eq(users.id, lessons.instructorId))
      .leftJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
      .where(and(eq(lessons.vehicleId, id), eq(lessons.status, "scheduled"), gte(lessons.startsAt, new Date())))
      .orderBy(asc(lessons.startsAt))
      .limit(15),
  ]);

  const studentIds = [...new Set([...upcoming.map((l) => l.studentId), ...fineRows.map((f) => f.studentId)].filter((x): x is string => !!x))];
  const fineInstructors = fineRows.map((f) => f.instructorId).filter((x): x is string => !!x);
  const ids = [...new Set([...studentIds, ...fineInstructors])];
  const nameRows = ids.length ? await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, ids)) : [];
  const nameOf = new Map(nameRows.map((n) => [n.id, n.name]));

  return {
    vehicle,
    staff,
    services,
    fuel,
    breakdowns: bds,
    fines: fineRows.map((f) => ({ ...f, student: f.studentId ? (nameOf.get(f.studentId) ?? null) : null, instructor: f.instructorId ? (nameOf.get(f.instructorId) ?? null) : null })),
    upcoming: upcoming.map((l) => ({ ...l, student: l.studentId ? (nameOf.get(l.studentId) ?? null) : null })),
    costPerKm: costPerKm([
      ...fuel.map((f) => ({ odometerKm: f.odometerKm, costInr: f.costInr })),
      ...services.map((s) => ({ odometerKm: s.odometerKm, costInr: s.costInr })),
    ]),
  };
}

/** Admins and instructors who can be a vehicle's breakdown contact. */
export async function listVehicleStaff() {
  const db = await getDb();
  return db.select({ id: users.id, name: users.name, role: users.role }).from(users).where(and(eq(users.active, true), inArray(users.role, ["admin", "instructor"]))).orderBy(asc(users.name));
}
