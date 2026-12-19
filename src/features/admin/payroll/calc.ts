/** Pure payroll maths. An instructor is paid for lessons delivered and for no-shows (they turned up). */
export type PayLesson = { status: string; durationMinutes: number; driveStartedAt?: Date | null; driveEndedAt?: Date | null };

/** Paid minutes of one lesson: the drive time logged at the wheel where there is one, else the booked minutes. */
export function paidMinutes(l: PayLesson): number {
  if (l.driveStartedAt && l.driveEndedAt) return Math.max(0, Math.round((l.driveEndedAt.getTime() - l.driveStartedAt.getTime()) / 60_000));
  return l.durationMinutes;
}

export function minutesTaught(lessons: PayLesson[]): number {
  return lessons.filter((l) => l.status === "completed" || l.status === "no_show").reduce((s, l) => s + paidMinutes(l), 0);
}

export function payoutAmount(minutes: number, hourlyRateInr: number): number {
  return Math.round((minutes / 60) * hourlyRateInr);
}

export const formatHours = (minutes: number) => (minutes / 60).toFixed(2);

/** Default pay period: the 1st to the last day of the month containing `now` (local). */
export function monthPeriod(now = new Date()): { from: string; to: string } {
  const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
}

export const isYmd = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
