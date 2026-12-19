import { Badge } from "@/components/ui/badge";
import { formatYmd } from "@/lib/format";
import { cn } from "@/lib/utils";
import { daysBetween } from "@/server/licence/dates";
import { paperStatus, type PaperStatus } from "./papers";

const tone: Record<PaperStatus, string> = {
  expired: "border-destructive/25 bg-destructive/10 text-destructive",
  due: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  ok: "border-border/60 bg-muted/50 text-foreground/80",
  none: "border-transparent bg-muted/40 text-muted-foreground",
};

/** Status badge for a paper expiry date: red expired, amber due within 14 days, quiet neutral ok. */
export function PaperBadge({ date, today }: { date: string | null; today: string }) {
  const s = paperStatus(date, today);
  const days = date ? daysBetween(today, date) : 0;
  const hint = s === "expired" ? `${-days}d overdue` : s === "due" ? (days === 0 ? "today" : `in ${days}d`) : "";
  return (
    <Badge variant="outline" className={cn("h-5 gap-1 rounded-md px-1.5 text-[11px] font-medium tabular-nums", tone[s])}>
      {date ? formatYmd(date) : "Not set"}
      {hint ? <span className="opacity-75">· {hint}</span> : null}
    </Badge>
  );
}

/** One labelled control, for compact admin forms. */
export function F({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1.5 text-[13px] font-medium text-ink-2", className)}>
      {label}
      {children}
    </label>
  );
}

/** Result/error banner driven by query-string flags. */
export function Notice({ error, children }: { error?: string; children?: React.ReactNode }) {
  if (!error && !children) return null;
  return (
    <p
      role={error ? "alert" : "status"}
      className={cn(
        "rounded-lg border px-4 py-2.5 text-sm",
        error
          ? "border-destructive/25 bg-destructive/10 text-destructive"
          : "border-emerald-600/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
      )}
    >
      {error ?? children}
    </p>
  );
}

export const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
