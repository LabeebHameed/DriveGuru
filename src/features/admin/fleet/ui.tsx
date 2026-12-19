import { Badge } from "@/components/ui/badge";
import { formatYmd } from "@/lib/format";
import { cn } from "@/lib/utils";
import { daysBetween } from "@/server/licence/dates";
import { paperStatus, type PaperStatus } from "./papers";

const tone: Record<PaperStatus, string> = {
  expired: "bg-red-500/15 text-red-600 dark:text-red-400",
  due: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  ok: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  none: "bg-muted text-muted-foreground",
};

/** Traffic-light badge for a paper date: red expired, amber due within 14 days, green ok. */
export function PaperBadge({ date, today }: { date: string | null; today: string }) {
  const s = paperStatus(date, today);
  const days = date ? daysBetween(today, date) : 0;
  const hint = s === "expired" ? `${-days}d overdue` : s === "due" ? (days === 0 ? "today" : `in ${days}d`) : s === "ok" ? "ok" : "";
  return (
    <Badge variant="ghost" className={cn("gap-1", tone[s])}>
      {date ? formatYmd(date) : "Not set"}
      {hint ? <span className="opacity-70">· {hint}</span> : null}
    </Badge>
  );
}

/** One labelled control, for compact admin forms. */
export function F({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn("flex min-w-32 flex-col gap-1 text-xs text-muted-foreground", className)}>
      {label}
      {children}
    </label>
  );
}

/** Result/error banner driven by query-string flags. */
export function Notice({ error, children }: { error?: string; children?: React.ReactNode }) {
  if (!error && !children) return null;
  return (
    <p role={error ? "alert" : "status"} className={cn("rounded-2xl px-4 py-2 text-sm", error ? "bg-destructive/10 text-destructive" : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400")}>
      {error ?? children}
    </p>
  );
}

export const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
