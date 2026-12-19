import { OPEN_HOUR, CLOSE_HOUR } from "@/server/scheduling/rules"
import { cn } from "@/lib/utils"
import { formatTime } from "@/lib/format"

export type TimelineLesson = {
  id: string
  startsAt: Date
  durationMinutes: number
  status: "scheduled" | "completed" | "cancelled" | "no_show"
  student: string
  kind: string
  pickupAddress: string | null
  problem: boolean
}

export type TimelineRow = {
  id: string
  label: string
  hint?: string
  /** Greyed out (instructor on leave / vehicle not available). */
  disabled?: boolean
  flag?: string
  action?: React.ReactNode
  lessons: TimelineLesson[]
}

const SPAN = (CLOSE_HOUR - OPEN_HOUR) * 60
const HOURS = Array.from({ length: CLOSE_HOUR - OPEN_HOUR }, (_, i) => OPEN_HOUR + i)
const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`

const tone: Record<TimelineLesson["status"], string> = {
  scheduled: "border border-primary/25 bg-primary/10 text-foreground hover:bg-primary/15",
  completed: "border border-emerald-600/25 bg-emerald-500/10 text-foreground/85 hover:bg-emerald-500/15",
  no_show: "border border-destructive/30 bg-destructive/10 text-destructive",
  cancelled: "hidden",
}

/** Rows across 6 AM to 8 PM; each lesson is a block placed by its start and length. */
export function Timeline({ rows, empty, isToday = false }: { rows: TimelineRow[]; empty: string; isToday?: boolean }) {
  if (!rows.length) return <p className="rounded-xl border border-dashed border-border bg-card/50 p-6 text-center text-sm text-muted-foreground">{empty}</p>

  const now = new Date()
  const nowMin = now.getHours() * 60 + now.getMinutes() - OPEN_HOUR * 60
  const showNowLine = isToday && nowMin >= 0 && nowMin <= SPAN
  const nowPct = (nowMin / SPAN) * 100

  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
      <p id="timeline-scroll-help" className="border-b px-4 py-2 text-xs text-muted-foreground">Scroll horizontally to see later lessons.</p>
      <div className="max-h-[60vh] overflow-auto" tabIndex={0} role="region" aria-label="Lesson timeline" aria-describedby="timeline-scroll-help">
        <div className="min-w-[1680px]">
          <div className="sticky top-0 z-30 grid grid-cols-[136px_1fr] sm:grid-cols-[210px_1fr] border-b border-border/80 bg-muted text-xs font-medium text-muted-foreground">
            <div className="sticky left-0 z-20 border-r border-border/60 bg-muted/95 px-3 py-2 backdrop-blur-sm">
              Instructor / Vehicle
            </div>
            <div className="relative grid" style={{ gridTemplateColumns: `repeat(${HOURS.length}, 1fr)` }}>
              {HOURS.map((h) => (
                <div key={h} className="border-l border-border/50 px-2.5 py-2 first:border-l-0 tabular-nums">
                  {hourLabel(h)}
                </div>
              ))}
              {showNowLine ? (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-10 w-px bg-destructive"
                  style={{ left: `${nowPct}%` }}
                >
                  <span className="absolute -bottom-1 -left-[3.5px] size-2 rounded-full bg-destructive" />
                </div>
              ) : null}
            </div>
          </div>
          {rows.map((row) => (
            <div
              key={row.id}
              className={cn(
                "grid grid-cols-[136px_1fr] sm:grid-cols-[210px_1fr] border-b border-border/60 last:border-b-0",
                row.disabled && "bg-destructive/[0.03]",
              )}
            >
              <div
                className={cn(
                  "sticky left-0 z-20 flex flex-col justify-center gap-1 border-r border-border/60 px-3 py-2 backdrop-blur-sm",
                  row.disabled ? "bg-muted/90" : "bg-card/95",
                )}
              >
                <div className={cn("truncate text-sm font-medium", row.disabled && "text-muted-foreground")}>{row.label}</div>
                {row.hint ? <div className="text-xs text-muted-foreground capitalize">{row.hint}</div> : null}
                {row.flag ? <div className="text-xs font-medium text-destructive">{row.flag}</div> : null}
                {row.action ? <div className="pt-0.5">{row.action}</div> : null}
              </div>
              <div
                className="relative min-h-15"
                style={{
                  backgroundImage: [
                    "linear-gradient(to right, color-mix(in oklch, currentColor 9%, transparent) 1px, transparent 1px)",
                    "linear-gradient(to right, color-mix(in oklch, currentColor 4%, transparent) 1px, transparent 1px)",
                  ].join(","),
                  backgroundSize: `calc(100% / ${HOURS.length}) 100%, calc(100% / ${HOURS.length * 2}) 100%`,
                }}
              >
                {showNowLine ? (
                  <div
                    className="pointer-events-none absolute top-0 bottom-0 z-10 w-px bg-destructive/70"
                    style={{ left: `${nowPct}%` }}
                  />
                ) : null}
                {row.lessons.map((l) => {
                  const startMin = l.startsAt.getHours() * 60 + l.startsAt.getMinutes() - OPEN_HOUR * 60
                  return (
                    <div
                      key={l.id}
                      title={`${formatTime(l.startsAt)} (${l.durationMinutes} min) · ${l.student} · ${l.kind}${l.pickupAddress ? ` · pickup: ${l.pickupAddress}` : ""}`}
                      className={cn(
                        "absolute top-1 bottom-1 z-10 flex flex-col justify-center overflow-hidden rounded-lg px-2.5 py-1 text-xs leading-snug transition-colors",
                        tone[l.status],
                        l.problem && "border-destructive/60 bg-destructive/10 text-destructive",
                      )}
                      style={{
                        left: `calc(${(startMin / SPAN) * 100}% + 2px)`,
                        width: `max(calc(${(l.durationMinutes / SPAN) * 100}% - 4px), 96px)`,
                      }}
                    >
                      <div className="truncate font-medium">{l.student}</div>
                      <div className="flex items-center gap-1 truncate text-[11px]">
                        <span className="tabular-nums">{formatTime(l.startsAt)}</span>
                        <span>·</span>
                        <span className="truncate">{l.kind}</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4 border-t border-border/70 bg-muted/20 px-4 py-2 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm border border-primary/35 bg-primary/15" />
          Scheduled
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm border border-emerald-600/35 bg-emerald-500/15" />
          Completed
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm border border-destructive/40 bg-destructive/15" />
          No-show / issue
        </span>
        {showNowLine ? (
          <span className="ml-auto flex items-center gap-1.5">
            <span className="h-2.5 w-0.5 bg-destructive" />
            Current time
          </span>
        ) : null}
      </div>
    </div>
  )
}
