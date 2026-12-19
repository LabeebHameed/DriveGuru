import "server-only";
import { and, asc, count, eq, gte, isNull, lt, lte, ne, notInArray, sum } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db/client";
import { breakdowns, enrollments, instructorLeave, leads, lessons, payments, users, vehicles } from "@/db/schema";
import { invoiceTotals } from "@/features/admin/billing/calc";
import { listInvoices } from "@/features/admin/billing/queries";
import { getLicenceBoard } from "@/features/admin/licence/queries";
import { rangeBounds, toYmd } from "@/features/admin/reports/range";

/** Headline numbers (kept for other admin pages). */
export async function getAdminStats() {
  const db = await getDb();
  const { start, end } = rangeBounds("today");
  const countRole = async (role: "student" | "instructor") =>
    (await db.select({ n: count() }).from(users).where(eq(users.role, role)))[0]?.n ?? 0;
  const [lessonsToday] = await db.select({ n: count() }).from(lessons).where(and(gte(lessons.startsAt, start), lt(lessons.startsAt, end)));
  const [vehicleCount] = await db.select({ n: count() }).from(vehicles);
  return {
    students: await countRole("student"),
    instructors: await countRole("instructor"),
    lessonsToday: lessonsToday?.n ?? 0,
    vehicles: vehicleCount?.n ?? 0,
  };
}

const daysUntil = (ymd: string, from: Date) => Math.round((new Date(`${ymd}T00:00:00`).getTime() - new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime()) / 86_400_000);

export type Alert = { kind: "vehicle" | "breakdown" | "licence" | "test" | "leave"; text: string; href: string; urgent: boolean };

/** Everything the admin dashboard shows: today at a glance, money, enquiries, alerts. */
export async function getDashboard(now = new Date()) {
  const db = await getDb();
  const today = rangeBounds("today", now);
  const month = rangeBounds("month", now);
  const todayYmd = toYmd(now);

  const learner = alias(users, "learner");
  const instructor = alias(users, "instructor");

  const [todayLessons, nextLessons, collectedToday, collectedMonth, invoiceRows, newLeads, followUps, fleet, openBreakdowns, licenceBoard, onLeave] = await Promise.all([
    db.select({ status: lessons.status, n: count() }).from(lessons).where(and(gte(lessons.startsAt, today.start), lt(lessons.startsAt, today.end))).groupBy(lessons.status),
    db
      .select({ id: lessons.id, vehicleId: lessons.vehicleId, durationMinutes: lessons.durationMinutes, startsAt: lessons.startsAt, kind: lessons.kind, learnerName: learner.name, leadName: leads.name, instructorName: instructor.name })
      .from(lessons)
      .innerJoin(instructor, eq(lessons.instructorId, instructor.id))
      .leftJoin(enrollments, eq(lessons.enrollmentId, enrollments.id))
      .leftJoin(learner, eq(enrollments.studentId, learner.id))
      .leftJoin(leads, eq(lessons.leadId, leads.id))
      .where(and(eq(lessons.status, "scheduled"), gte(lessons.startsAt, now)))
      .orderBy(asc(lessons.startsAt))
      .limit(6),
    db.select({ v: sum(payments.amountInr) }).from(payments).where(and(gte(payments.paidAt, today.start), lt(payments.paidAt, today.end))),
    db.select({ v: sum(payments.amountInr) }).from(payments).where(and(gte(payments.paidAt, month.start), lt(payments.paidAt, month.end))),
    listInvoices(),
    db.select({ n: count() }).from(leads).where(eq(leads.status, "new")),
    db.select({ id: leads.id, name: leads.name, followUpOn: leads.followUpOn }).from(leads).where(and(lte(leads.followUpOn, todayYmd), notInArray(leads.status, ["converted", "lost"]))).orderBy(asc(leads.followUpOn)),
    db.select().from(vehicles).where(ne(vehicles.status, "retired")),
    db.select({ id: breakdowns.id, description: breakdowns.description, vehicle: vehicles.name }).from(breakdowns).innerJoin(vehicles, eq(breakdowns.vehicleId, vehicles.id)).where(isNull(breakdowns.resolvedAt)),
    getLicenceBoard(),
    db
      .select({ name: users.name, toDate: instructorLeave.toDate })
      .from(instructorLeave)
      .innerJoin(users, eq(instructorLeave.instructorId, users.id))
      .where(and(lte(instructorLeave.fromDate, todayYmd), gte(instructorLeave.toDate, todayYmd))),
  ]);

  const alerts: Alert[] = [];
  const paperLabels = [
    ["insuranceExpiresOn", "insurance"],
    ["pucExpiresOn", "PUC"],
    ["fitnessExpiresOn", "fitness certificate"],
    ["nextServiceDueOn", "service"],
  ] as const;
  for (const v of fleet) {
    for (const [key, label] of paperLabels) {
      const due = v[key];
      if (!due) continue;
      const d = daysUntil(due, now);
      if (d <= 14) alerts.push({ kind: "vehicle", text: `${v.name}: ${label} ${d < 0 ? `overdue by ${-d} day${d === -1 ? "" : "s"}` : d === 0 ? "due today" : `due in ${d} day${d === 1 ? "" : "s"}`}`, href: "/admin/vehicles", urgent: d <= 3 });
    }
  }
  for (const b of openBreakdowns) alerts.push({ kind: "breakdown", text: `${b.vehicle} broken down: ${b.description}`, href: "/admin/vehicles", urgent: true });
  const link = (studentId: string) => `/admin/students/${studentId}#licence`;
  for (const c of licenceBoard.alerts.expiring) {
    alerts.push({ kind: "licence", text: `${c.name}: learner licence ${c.days < 0 ? "has expired" : `expires in ${c.days} day${c.days === 1 ? "" : "s"}`}`, href: link(c.studentId), urgent: c.days <= 7 });
  }
  for (const c of licenceBoard.alerts.eligible) alerts.push({ kind: "licence", text: `${c.name}: eligible for the RTO test, none booked yet`, href: link(c.studentId), urgent: false });
  for (const t of licenceBoard.alerts.testsSoon) alerts.push({ kind: "test", text: `${t.name}: driving test on ${t.testDate}`, href: link(t.studentId), urgent: false });
  for (const l of onLeave) alerts.push({ kind: "leave", text: `${l.name} is on leave today (back after ${l.toDate})`, href: "/admin/instructors", urgent: false });

  const statusCounts = Object.fromEntries(todayLessons.map((r) => [r.status, r.n])) as Partial<Record<"scheduled" | "completed" | "cancelled" | "no_show", number>>;
  return {
    lessonsToday: { total: todayLessons.reduce((s, r) => s + r.n, 0), byStatus: statusCounts },
    nextLessons: nextLessons.map((l) => ({ id: l.id, vehicleId: l.vehicleId, durationMinutes: l.durationMinutes, startsAt: l.startsAt, kind: l.kind, who: l.learnerName ?? l.leadName ?? "Trial", instructor: l.instructorName })),
    collectedTodayInr: Number(collectedToday[0]?.v ?? 0),
    collectedMonthInr: Number(collectedMonth[0]?.v ?? 0),
    outstandingInr: invoiceTotals(invoiceRows).outstandingInr,
    newEnquiries: newLeads[0]?.n ?? 0,
    followUps,
    alerts: alerts.sort((a, b) => Number(b.urgent) - Number(a.urgent)),
  };
}
