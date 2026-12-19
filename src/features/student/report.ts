const timeZone = "Asia/Kolkata";
const day = new Intl.DateTimeFormat("en-CA", { timeZone });
const stamp = new Intl.DateTimeFormat("en-IN", {
  timeZone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
});
export const schoolDay = (date: Date) => day.format(date);
export const lessonTime = (date: Date) => stamp.format(date);

type Row = { startsAt: Date; status: string; durationMinutes: number };

export function dailyStats(rows: Row[], date: string) {
  const done = rows.filter(row => row.status === "completed" && schoolDay(row.startsAt) === date);
  return { count: done.length, minutes: done.reduce((sum, row) => sum + row.durationMinutes, 0) };
}
