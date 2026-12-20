import { IST_OFFSET_MIN, istParts, ymd } from "@/server/scheduling/rules";

export const RANGES = ["today", "week", "month", "previous"] as const;
export type ReportRange = (typeof RANGES)[number];
export const RANGE_LABEL: Record<ReportRange, string> = { today: "Today", week: "This week", month: "This month", previous: "Last month" };
export const isRange = (v: unknown): v is ReportRange => typeof v === "string" && (RANGES as readonly string[]).includes(v);
export const parseRange = (v: unknown, fallback: ReportRange = "week"): ReportRange => isRange(v) ? v : fallback;
export const toYmd = ymd;

/** Half-open school calendar intervals, even when deployed on a UTC host. */
export function rangeBounds(range: ReportRange, now = new Date()) {
  const { year, month, day } = istParts(now);
  const midnight = (m: number, d: number) => new Date(Date.UTC(year, m - 1, d) - IST_OFFSET_MIN * 60_000);
  if (range === "today") return { start: midnight(month, day), end: midnight(month, day + 1) };
  if (range === "week") {
    const monday = day - (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7;
    return { start: midnight(month, monday), end: midnight(month, monday + 7) };
  }
  const m = range === "previous" ? month - 1 : month;
  return { start: midnight(m, 1), end: midnight(m + 1, 1) };
}

const short = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const monthYear = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

export function rangeLabel(range: ReportRange, now = new Date()): string {
  const { start, end } = rangeBounds(range, now);
  if (range === "today") return short.format(start);
  if (range === "week") return `${short.format(start)} – ${short.format(end.getTime() - 1)}`;
  return monthYear.format(start);
}
