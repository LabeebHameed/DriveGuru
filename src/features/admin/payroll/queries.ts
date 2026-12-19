import "server-only";
import { and, desc, eq, gte, inArray, lt } from "drizzle-orm";
import { getDb } from "@/db/client";
import { instructorPayouts, lessons, users } from "@/db/schema";
import { minutesTaught, payoutAmount } from "./calc";

const parseYmd = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y!, m! - 1, d!);
};

/** Minutes taught and pay per instructor for [from, to] (inclusive local dates). */
export async function getPayrollRows(from: string, to: string) {
  const db = await getDb();
  const start = parseYmd(from);
  const end = parseYmd(to);
  end.setDate(end.getDate() + 1);

  const instructors = await db
    .select({ id: users.id, name: users.name, hourlyRateInr: users.hourlyRateInr })
    .from(users)
    .where(and(eq(users.role, "instructor"), eq(users.active, true)))
    .orderBy(users.name);
  const done = await db
    .select({ instructorId: lessons.instructorId, status: lessons.status, durationMinutes: lessons.durationMinutes, driveStartedAt: lessons.driveStartedAt, driveEndedAt: lessons.driveEndedAt })
    .from(lessons)
    .where(and(gte(lessons.startsAt, start), lt(lessons.startsAt, end), inArray(lessons.status, ["completed", "no_show"])));
  const existing = await db
    .select({ instructorId: instructorPayouts.instructorId })
    .from(instructorPayouts)
    .where(and(eq(instructorPayouts.periodStart, from), eq(instructorPayouts.periodEnd, to)));
  const paidOut = new Set(existing.map((e) => e.instructorId));

  return instructors.map((i) => {
    const minutes = minutesTaught(done.filter((l) => l.instructorId === i.id));
    const rate = i.hourlyRateInr ?? 0;
    return { ...i, minutes, rate, amountInr: payoutAmount(minutes, rate), hasPayout: paidOut.has(i.id), missingRate: i.hourlyRateInr == null };
  });
}

export async function listPayouts(instructorId?: string) {
  const db = await getDb();
  return db
    .select({
      id: instructorPayouts.id,
      instructorId: instructorPayouts.instructorId,
      instructorName: users.name,
      periodStart: instructorPayouts.periodStart,
      periodEnd: instructorPayouts.periodEnd,
      minutesTaught: instructorPayouts.minutesTaught,
      hourlyRateInr: instructorPayouts.hourlyRateInr,
      amountInr: instructorPayouts.amountInr,
      paidAt: instructorPayouts.paidAt,
    })
    .from(instructorPayouts)
    .innerJoin(users, eq(instructorPayouts.instructorId, users.id))
    .where(instructorId ? eq(instructorPayouts.instructorId, instructorId) : undefined)
    .orderBy(desc(instructorPayouts.createdAt));
}
