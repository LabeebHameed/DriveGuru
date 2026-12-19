import "server-only";
import { and, count, eq, gte, inArray, lt, ne, sum } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  breakdowns,
  courses,
  enrollments,
  fuelLogs,
  invoiceItems,
  invoices,
  leads,
  lessons,
  licenceCases,
  payments,
  users,
  vehicleServices,
  vehicles,
} from "@/db/schema";
import { CATEGORIES, type Category, type Method } from "@/features/admin/billing/labels";
import { listInvoices } from "@/features/admin/billing/queries";
import { invoiceTotals } from "@/features/admin/billing/calc";
import { allocatePayment, firstTryPassRate } from "./allocate";
import { rangeBounds, rangeLabel, toYmd, type ReportRange } from "./range";

export type Metrics = {
  range: ReportRange;
  label: string;
  start: Date;
  end: Date;
  trend: {label: string; billed: number; collected: number}[];
  incomeInr: number;
  byCategory: Record<Category, number>;
  byMethod: Record<Method, number>;
  perCourse: { name: string; amountInr: number }[];
  billedInr: number;
  collectedInr: number;
  outstandingInr: number;
  lessonsDelivered: number;
  vehicles: { id: string; name: string; regNumber: string; fuelInr: number; serviceInr: number; repairInr: number; totalInr: number; lessons: number; costPerLessonInr: number | null }[];
  passRate: { passedFirstTry: number; tookTest: number; pct: number | null };
  enquiries: { created: number; converted: number; ratePct: number | null; bySource: { source: string; created: number; converted: number }[] };
  newLearners: number;
};

const num = (v: string | number | null | undefined) => Number(v ?? 0);

export async function getMetrics(range: ReportRange, now = new Date()): Promise<Metrics> {
  const db = await getDb();
  const { start, end } = rangeBounds(range, now);
  const startYmd = toYmd(start);
  const endYmd = toYmd(end);

  // Payments in range, each tagged with its invoice's course (if it came from an enrolment).
  const paid = await db
    .select({
      paidAt: payments.paidAt,
      invoiceId: payments.invoiceId,
      amountInr: payments.amountInr,
      method: payments.method,
      gstRatePct: invoices.gstRatePct,
      course: courses.name,
    })
    .from(payments)
    .innerJoin(invoices, eq(payments.invoiceId, invoices.id))
    .leftJoin(enrollments, eq(invoices.enrollmentId, enrollments.id))
    .leftJoin(courses, eq(enrollments.courseId, courses.id))
    .where(and(gte(payments.paidAt, start), lt(payments.paidAt, end)));

  const invoiceIds = [...new Set(paid.map((p) => p.invoiceId))];
  const items = invoiceIds.length
    ? await db
        .select({ invoiceId: invoiceItems.invoiceId, category: invoiceItems.category, amountInr: invoiceItems.amountInr, gstApplicable: invoiceItems.gstApplicable })
        .from(invoiceItems)
        .where(inArray(invoiceItems.invoiceId, invoiceIds))
    : [];
  const itemsByInvoice = new Map<string, typeof items>();
  for (const it of items) itemsByInvoice.set(it.invoiceId, [...(itemsByInvoice.get(it.invoiceId) ?? []), it]);

  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
  const byMethod: Record<Method, number> = { cash: 0, card: 0, upi: 0 };
  const courseTotals = new Map<string, number>();
  let incomeInr = 0;
  for (const p of paid) {
    incomeInr += p.amountInr;
    byMethod[p.method] += p.amountInr;
    const name = p.course ?? "Ad-hoc invoices";
    courseTotals.set(name, (courseTotals.get(name) ?? 0) + p.amountInr);
    const split = allocatePayment(p.amountInr, itemsByInvoice.get(p.invoiceId) ?? [], p.gstRatePct);
    for (const c of CATEGORIES) byCategory[c] += split[c] ?? 0;
  }
  const perCourse = [...courseTotals].map(([name, amountInr]) => ({ name, amountInr })).sort((a, b) => b.amountInr - a.amountInr);

  const issued = await db
    .select({ at: invoices.issuedAt, amount: invoices.totalInr })
    .from(invoices)
    .where(and(gte(invoices.issuedAt, start), lt(invoices.issuedAt, end), ne(invoices.status, "void")));
  const trend = [];
  const cursor = new Date(start);
  const index = (d: Date) => range === "today" ? Math.floor(d.getHours()/3) : Math.round((Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()) - Date.UTC(start.getFullYear(),start.getMonth(),start.getDate())) / 86400000);
  while (cursor < end) {
    const label = range === "today" ? String(cursor.getHours()).padStart(2,"0")+":00"
      : cursor.toLocaleDateString("en-IN", { day: "numeric", month:"short" });
    trend.push({ label, billed:0, collected:0 });
    if (range === "today") cursor.setHours(cursor.getHours()+3);
    else cursor.setDate(cursor.getDate()+1);
  }
  for (const row of issued) trend[index(row.at)]!.billed += row.amount;
  for (const row of paid) trend[index(row.paidAt)]!.collected += row.amountInr;
  const { outstandingInr } = invoiceTotals(await listInvoices());

  // Lessons delivered, per vehicle and overall.
  const delivered = await db
    .select({ vehicleId: lessons.vehicleId, n: count() })
    .from(lessons)
    .where(and(gte(lessons.startsAt, start), lt(lessons.startsAt, end), eq(lessons.status, "completed")))
    .groupBy(lessons.vehicleId);
  const lessonsDelivered = delivered.reduce((s, d) => s + d.n, 0);
  const lessonsByVehicle = new Map(delivered.map((d) => [d.vehicleId, d.n]));

  // Vehicle running costs in the range.
  const [fleet, fuel, services, repairs] = await Promise.all([
    db.select({ id: vehicles.id, name: vehicles.name, regNumber: vehicles.regNumber }).from(vehicles).where(ne(vehicles.status, "retired")),
    db.select({ id: fuelLogs.vehicleId, v: sum(fuelLogs.costInr) }).from(fuelLogs).where(and(gte(fuelLogs.filledOn, startYmd), lt(fuelLogs.filledOn, endYmd))).groupBy(fuelLogs.vehicleId),
    db.select({ id: vehicleServices.vehicleId, v: sum(vehicleServices.costInr) }).from(vehicleServices).where(and(gte(vehicleServices.servicedOn, startYmd), lt(vehicleServices.servicedOn, endYmd))).groupBy(vehicleServices.vehicleId),
    db.select({ id: breakdowns.vehicleId, v: sum(breakdowns.repairCostInr) }).from(breakdowns).where(and(gte(breakdowns.reportedAt, start), lt(breakdowns.reportedAt, end))).groupBy(breakdowns.vehicleId),
  ]);
  const toMap = (rows: { id: string; v: string | null }[]) => new Map(rows.map((r) => [r.id, num(r.v)]));
  const fuelBy = toMap(fuel);
  const serviceBy = toMap(services);
  const repairBy = toMap(repairs);
  const vehicleRows = fleet.map((v) => {
    const fuelInr = fuelBy.get(v.id) ?? 0;
    const serviceInr = serviceBy.get(v.id) ?? 0;
    const repairInr = repairBy.get(v.id) ?? 0;
    const totalInr = fuelInr + serviceInr + repairInr;
    const lessonCount = lessonsByVehicle.get(v.id) ?? 0;
    return { ...v, fuelInr, serviceInr, repairInr, totalInr, lessons: lessonCount, costPerLessonInr: lessonCount ? Math.round(totalInr / lessonCount) : null };
  });

  // First-try pass rate (tests taken in range) and enquiry conversion / new learners (in range).
  const passRate = firstTryPassRate(
    await db.select({ stage: licenceCases.stage, attempts: licenceCases.attempts, testDate: licenceCases.testDate, updatedAt: licenceCases.updatedAt }).from(licenceCases),
    { start: startYmd, end: endYmd },
  );
  const leadRows = await db
    .select({ source: leads.source, status: leads.status })
    .from(leads)
    .where(and(gte(leads.createdAt, start), lt(leads.createdAt, end)));
  const sources = new Map<string, { created: number; converted: number }>();
  for (const l of leadRows) {
    const s = sources.get(l.source) ?? { created: 0, converted: 0 };
    s.created += 1;
    if (l.status === "converted") s.converted += 1;
    sources.set(l.source, s);
  }
  const converted = leadRows.filter((l) => l.status === "converted").length;
  const [learners] = await db
    .select({ n: count() })
    .from(users)
    .where(and(eq(users.role, "student"), gte(users.createdAt, start), lt(users.createdAt, end)));

  return {
    range,
    label: rangeLabel(range, now),
    start,
    end,
    incomeInr,
    byCategory,
    byMethod,
    perCourse,
    trend,
    billedInr: issued.reduce((sum,row) => sum + row.amount, 0),
    collectedInr: incomeInr,
    outstandingInr,
    lessonsDelivered,
    vehicles: vehicleRows,
    passRate,
    enquiries: {
      created: leadRows.length,
      converted,
      ratePct: leadRows.length ? Math.round((converted / leadRows.length) * 100) : null,
      bySource: [...sources].map(([source, v]) => ({ source, ...v })).sort((a, b) => b.created - a.created),
    },
    newLearners: learners?.n ?? 0,
  };
}
