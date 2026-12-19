/** School-wide scheduling rules (pure, no DB). The school runs on Indian Standard Time, whatever the server's own zone is. */

/** Asia/Kolkata is UTC+05:30 all year (no daylight saving). */
export const IST_OFFSET_MIN = 330;

/** Calendar parts of an instant as seen in IST. */
export function istParts(d: Date): { year: number; month: number; day: number; hour: number; minute: number } {
  const s = new Date(d.getTime() + IST_OFFSET_MIN * 60_000);
  return { year: s.getUTCFullYear(), month: s.getUTCMonth() + 1, day: s.getUTCDate(), hour: s.getUTCHours(), minute: s.getUTCMinutes() };
}

/** Minutes since IST midnight. */
export function istMinuteOfDay(d: Date): number {
  const p = istParts(d);
  return p.hour * 60 + p.minute;
}

/** The instant at `hour:minute` IST on the IST calendar day of `day`. */
export function istAt(day: Date, hour = 0, minute = 0): Date {
  const p = istParts(day);
  return new Date(Date.UTC(p.year, p.month - 1, p.day, hour, minute) - IST_OFFSET_MIN * 60_000);
}

/** IST midnight that starts the day of `d`. */
export const startOfIstDay = (d: Date) => istAt(d);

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

/** Inside school hours (06:00-20:00 IST) and on the same day. */
export function withinSchoolHours(startsAt: Date, durationMinutes: number): boolean {
  const end = endOf(startsAt, durationMinutes);
  const startMin = istMinuteOfDay(startsAt);
  const endMin = startMin + durationMinutes;
  return ymd(startsAt) === ymd(new Date(end.getTime() - 1)) && startMin >= OPEN_HOUR * 60 && endMin <= CLOSE_HOUR * 60;
}

export function withinShift(shift: Shift | null | undefined, startsAt: Date, durationMinutes: number): boolean {
  const [from, to] = SHIFT_HOURS[shift ?? "both"];
  const startMin = istMinuteOfDay(startsAt);
  return startMin >= from * 60 && startMin + durationMinutes <= to * 60;
}

/** A cancellation less than 3 hours before the start still counts against the course. */
export function isLateCancel(startsAt: Date, now: Date = new Date()): boolean {
  return startsAt.getTime() - now.getTime() < LATE_CANCEL_HOURS * 3_600_000;
}

/** YYYY-MM-DD of the IST calendar day. */
export function ymd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const t = istParts(d);
  return `${t.year}-${p(t.month)}-${p(t.day)}`;
}
