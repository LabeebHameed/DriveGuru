const date = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });
const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true });

export const formatDate = (d: Date) => date.format(d);
export const formatTime = (d: Date) => time.format(d);

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const dateTime = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });

export const formatInr = (n: number) => inr.format(n);
export const formatDateTime = (d: Date) => dateTime.format(d);
/** "2026-12-21" -> "21 Dec 2026". */
export const formatYmd = (s: string | null | undefined) =>
  s ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }).format(new Date(`${s}T00:00:00+05:30`)) : "—";
