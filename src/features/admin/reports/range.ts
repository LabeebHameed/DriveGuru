export const RANGES = ["today", "week", "month"] as const;
export type ReportRange = (typeof RANGES)[number];
export const RANGE_LABEL: Record<ReportRange, string> = { today: "Today", week: "This week", month: "This month" };

export const isRange = (v: unknown): v is ReportRange => typeof v === "string" && (RANGES as readonly string[]).includes(v);
export const parseRange = (v: unknown, fallback: ReportRange = "week"): ReportRange => (isRange(v) ? v : fallback);

/** Local-time YYYY-MM-DD. */
export const toYmd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** [start, end) in local time. Weeks start on Monday. */
export function rangeBounds(range: ReportRange, now = new Date()): { start: Date; end: Date } {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (range === "today") return { start: day, end: new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1) };
  if (range === "week") {
    const sinceMonday = (day.getDay() + 6) % 7;
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate() - sinceMonday);
    return { start, end: new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7) };
  }
  return { start: new Date(day.getFullYear(), day.getMonth(), 1), end: new Date(day.getFullYear(), day.getMonth() + 1, 1) };
}

const short = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
const monthYear = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" });

export function rangeLabel(range: ReportRange, now = new Date()): string {
  const { start, end } = rangeBounds(range, now);
  const last = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1);
  if (range === "today") return short.format(start);
  if (range === "week") return `${short.format(start)} – ${short.format(last)}`;
  return monthYear.format(start);
}
