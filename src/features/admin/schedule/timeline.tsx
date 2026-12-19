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
  scheduled: "bg-primary/15 text-foreground ring-primary/40",
  completed: "bg-muted text-muted-foreground ring-foreground/10",
  no_show: "bg-destructive/10 text-destructive ring-destructive/30",
  cancelled: "hidden",
}

/** Rows across 6 AM to 8 PM; each lesson is a block placed by its start and length. */
export function Timeline({ rows, empty }: { rows: TimelineRow[]; empty: string }) {
  if (!rows.length) return <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">{empty}</p>
  return (
    <div className="overflow-x-auto rounded-2xl ring-1 ring-foreground/10">
      <div className="min-w-[1300px]">
        <div className="grid grid-cols-[200px_1fr] border-b bg-muted/50 text-xs text-muted-foreground">
          <div className="px-3 py-2" />
          <div className="grid" style={{ gridTemplateColumns: `repeat(${HOURS.length}, 1fr)` }}>
            {HOURS.map((h) => (
              <div key={h} className="border-l px-1 py-2">
                {hourLabel(h)}
              </div>
            ))}
          </div>
        </div>
        {rows.map((row) => (
          <div key={row.id} className={cn("grid grid-cols-[200px_1fr] border-b last:border-b-0", row.disabled && "bg-muted/40")}>
            <div className="flex flex-col gap-1 px-3 py-2">
              <div className={cn("text-sm font-medium", row.disabled && "text-muted-foreground")}>{row.label}</div>
              {row.hint ? <div className="text-xs text-muted-foreground">{row.hint}</div> : null}
              {row.flag ? <div className="text-xs font-medium text-destructive">{row.flag}</div> : null}
              {row.action}
            </div>
            <div
              className="relative h-16 border-l"
              style={{ backgroundImage: "linear-gradient(to right, color-mix(in oklch, currentColor 10%, transparent) 1px, transparent 1px)", backgroundSize: `calc(100% / ${HOURS.length}) 100%` }}
            >
              {row.lessons.map((l) => {
                const startMin = l.startsAt.getHours() * 60 + l.startsAt.getMinutes() - OPEN_HOUR * 60
                return (
                  <div
                    key={l.id}
                    title={`${formatTime(l.startsAt)} · ${l.student} · ${l.kind}${l.pickupAddress ? ` · pickup: ${l.pickupAddress}` : ""}`}
                    className={cn("absolute top-1.5 bottom-1.5 overflow-hidden rounded-lg px-1.5 py-0.5 text-[11px] leading-tight ring-1", tone[l.status], l.problem && "ring-2 ring-destructive")}
                    style={{ left: `${(startMin / SPAN) * 100}%`, width: `${(l.durationMinutes / SPAN) * 100}%` }}
                  >
                    <div className="truncate font-medium">{l.student}</div>
                    <div className="truncate opacity-80">{l.kind}</div>
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
