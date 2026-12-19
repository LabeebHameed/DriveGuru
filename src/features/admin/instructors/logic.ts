/** Monday 00:00 to next Monday 00:00 around `now` (local time). */
export function weekBounds(now: Date): { start: Date; end: Date } {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return { start, end };
}

/** First of the month 00:00 to first of next month (local time). */
export function monthBounds(now: Date): { start: Date; end: Date } {
  return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: new Date(now.getFullYear(), now.getMonth() + 1, 1) };
}

/** Hours with one decimal, e.g. 450 minutes -> 7.5. */
export const hoursFromMinutes = (minutes: number) => Math.round((minutes / 60) * 10) / 10;

/** Start of the first day to the start of the day after the last (leave covers whole days, inclusive). */
export function leaveRange(fromDate: string, toDate: string): { start: Date; end: Date } {
  const start = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate}T00:00:00`);
  end.setDate(end.getDate() + 1);
  return { start, end };
}
