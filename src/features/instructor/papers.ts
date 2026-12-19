const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type PaperStatus = { text: string; tone: "ok" | "warn" | "none" };

/** A paper's due date (YYYY-MM-DD) against today's date (YYYY-MM-DD, school time): warn within 30 days or once expired. */
export function paperStatus(due: string | null | undefined, today: string): PaperStatus {
  if (!due) return { text: "Not recorded", tone: "none" };
  const days = Math.round((Date.parse(due + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86_400_000);
  if (Number.isNaN(days)) return { text: "Not recorded", tone: "none" };
  if (days < 0) return { text: "Expired", tone: "warn" };
  if (days === 0) return { text: "Due today", tone: "warn" };
  if (days <= 30) return { text: `${days} day${days === 1 ? "" : "s"} left`, tone: "warn" };
  return { text: `${months[Number(due.slice(5, 7)) - 1]} ${due.slice(0, 4)}`, tone: "ok" };
}
