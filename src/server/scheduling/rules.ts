/** School-wide scheduling rules (pure, no DB). */

export const OPEN_HOUR = 6;
export const CLOSE_HOUR = 20;
/** Cancelling less than this many hours before the start still counts the lesson. */
export const LATE_CANCEL_HOURS = 3;
export const SHIFT_HOURS = {
  morning: [6, 13],
  evening: [13, 20],
  both: [6, 20],
} as const;

export type Shift = keyof typeof SHIFT_HOURS;

export const lessonMinutesFor = (vehicleType: "car" | "two_wheeler") => (vehicleType === "car" ? 45 : 30);

export function endOf(startsAt: Date, durationMinutes: number): Date {
  return new Date(startsAt.getTime() + durationMinutes * 60_000);
}

/** Half-open interval overlap: [aStart, aEnd) vs [bStart, bEnd). */
export function overlaps(aStart: Date, aMinutes: number, bStart: Date, bMinutes: number): boolean {
  return aStart < endOf(bStart, bMinutes) && bStart < endOf(aStart, aMinutes);
}

/** Inside school hours (06:00-20:00 local) and on the same day. */
export function withinSchoolHours(startsAt: Date, durationMinutes: number): boolean {
  const end = endOf(startsAt, durationMinutes);
  const startMin = startsAt.getHours() * 60 + startsAt.getMinutes();
  const endMin = startMin + durationMinutes;
  return startsAt.toDateString() === new Date(end.getTime() - 1).toDateString() && startMin >= OPEN_HOUR * 60 && endMin <= CLOSE_HOUR * 60;
}

export function withinShift(shift: Shift | null | undefined, startsAt: Date, durationMinutes: number): boolean {
  const [from, to] = SHIFT_HOURS[shift ?? "both"];
  const startMin = startsAt.getHours() * 60 + startsAt.getMinutes();
  return startMin >= from * 60 && startMin + durationMinutes <= to * 60;
}

/** A cancellation less than 3 hours before the start still counts against the course. */
export function isLateCancel(startsAt: Date, now: Date = new Date()): boolean {
  return startsAt.getTime() - now.getTime() < LATE_CANCEL_HOURS * 3_600_000;
}

/** Local YYYY-MM-DD. */
export function ymd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
