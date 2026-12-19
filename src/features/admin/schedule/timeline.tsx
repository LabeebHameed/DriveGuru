"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { IconAlertCircle as CircleAlert, IconX as X } from "@tabler/icons-react"
import { Button } from "@/components/ui/button"
import { Empty } from "@/features/admin/ui"
import { CLOSE_HOUR, OPEN_HOUR, SHIFT_HOURS, type Shift } from "@/server/scheduling/rules"
import { formatInr } from "@/lib/format"
import { BookForm, type BookingOptions } from "./book-form"
import { reassignAction } from "./actions"
import { ActionForm } from "./action-form"
import { LessonActions } from "./lesson-actions"
import { clock, position, spanPercent } from "./openings"

type Lesson = {
  id: string; student: string; studentId: string | null; leadId: string | null
  instructor: string; vehicle: string | null; instructors: string; vehicles: string | null
  start: number; time: string; duration: number; status: string; issues: string[]
  kind: string; price: number | null; pickup: string | null; late: boolean
}
type Row = { id: string; name: string; hint: string; flag: string; shift: Shift | null; reassign: boolean }
type Props = BookingOptions & {
  view: "instructors" | "vehicles"; resource?: string; label: string; selected?: string
  rows: Row[]; lessons: Lesson[]; controls: React.ReactNode; week: React.ReactNode
}
const hours = Array.from({length:CLOSE_HOUR - OPEN_HOUR}, (_,i) => OPEN_HOUR + i)
const left = (n: number) => position(n) + "%"
const span = (n: number) => spanPercent(n) + "%"

export function Timeline(props: Props) {
  const { view, resource, rows, lessons, date, slots, selected } = props
  const params = useSearchParams()
  const returnToBoard = (lesson?: string) => {
    const query = new URLSearchParams(params)
    query.set("date", date)
    if (lesson) query.set("lesson", lesson)
    else query.delete("lesson")
    return "?back=" + encodeURIComponent("/admin/schedule?" + query)
  }
  const [agenda, setAgenda] = useState(false)
  useEffect(() => {
    const query = matchMedia("(max-width: 760px)")
    const update = () => setAgenda(query.matches)
    update()
    query.addEventListener("change",update)
    return () => query.removeEventListener("change",update)
  }, [])
  const [panel, setPanel] = useState<{lesson: Lesson} | {row?: Row; time?: number} | null>(() => {
    const lesson = lessons.find(l => l.id === selected)
    return lesson ? { lesson } : null
  })
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (panel && !dialog.current?.open) dialog.current?.showModal()
  }, [panel])
  const original = panel && "lesson" in panel ? panel.lesson : null
  const updated = original && lessons.find(l => l.id === original.id)
  const current = updated ?? original
  const filter = panel && "row" in panel ? panel.row?.id : resource
  const choices = filter ? slots.filter(s => s[view].includes(filter)).map(s => ({...s, [view]: [filter]})) : slots
  const reassign = (id: string) => (
    <ActionForm action={reassignAction} fields={{ kind: view === "vehicles" ? "vehicle" : "instructor", id, date }}
      label="Reassign all" variant="destructive" size="xs" />
  )
  const visible = lessons.filter(l => !resource || l[view] === resource)
  const pickups = visible.filter(l => l.pickup && l.status === "scheduled").length
  const conflicts = visible.filter(l => l.issues.length)
  return <>
    <div className="work-line">{props.controls}<Button onClick={() => setPanel({})}>Book lesson</Button></div>
    {props.week}
    <div className="work-line">
      <h2>{props.label}</h2>
      <span>{visible.filter(l => ["scheduled","completed"].includes(l.status)).length} lessons</span>
      <span>{pickups} {pickups === 1 ? "pickup" : "pickups"}</span>
    </div>
    {conflicts.map(l => <button key={l.id} className="issue-row" onClick={() => setPanel({lesson:l})}>
      <CircleAlert size={16} />{l.time} · {l.student} — {l.issues.join(", ")}
    </button>)}
    <div className="dispatch-grid" tabIndex={0} role="region" aria-label="Day dispatch board">
      <div className="dispatch-row hours"><strong>{view === "vehicles" ? "Vehicle" : "Instructor"}</strong>
        <div>{hours.map(h => <span key={h}>{clock(h * 60)}</span>)}</div>
      </div>
      {rows.map(row => {
        const [from,to] = SHIFT_HOURS[row.shift ?? "both"]
        const starts = [...new Set(slots.filter(s => s[view].includes(row.id)).map(s => s.start))]
        const assigned = visible.filter(l => l[view] === row.id && l.status !== "cancelled")
        return <div className="dispatch-row" key={row.id}>
          <div className="dispatch-label">
            <Link href={`/admin/${view}/${row.id}${returnToBoard()}`}>{row.name}</Link>
            <small className={row.flag ? "work-danger" : ""}>{row.flag || row.hint}</small>
            {row.reassign && reassign(row.id)}
          </div>
          <div className="track">
            {!row.flag && <div className="on-shift" style={{left:left(from*60),width:span((to-from)*60)}} />}
            {starts.filter((n,i) => !i || n - starts[i-1]! > 15 || n % 60 === 0).map(n =>
              <button key={n} className="opening" title={`Book ${row.name} at ${clock(n)}`} style={{left:left(n),width:span(Math.min(30,60 - n%60))}}
                onClick={() => setPanel({row,time:n})}>+ {clock(n)}</button>)}
            {assigned.map(l => <button key={l.id} className="lesson-block" data-state={l.issues.length ? "problem" : l.status}
              style={{left:left(l.start),width:span(l.duration)}} onClick={() => setPanel({lesson:l})}
              title={`${l.time} · ${l.student} · ${l.status} ${l.issues.join(", ")}`}>
              <strong>{l.student}</strong><small>{l.time} · {l.duration}m</small>
            </button>)}
          </div>
        </div>
      })}
      {!rows.length && <Empty>No resources available.</Empty>}
    </div>
    <details className="agenda" open={agenda} onToggle={e => setAgenda(e.currentTarget.open)}>
      <summary>All lessons ({visible.length})</summary>
      {rows.map(row => row.reassign && <div key={row.id} className="work-line"><strong>{row.name} · {row.flag}</strong>{reassign(row.id)}</div>)}
      <div className="agenda-items">
        {visible.map(l => <button key={l.id} onClick={() => setPanel({lesson:l})}>
          <time>{l.time}</time><span>{l.student}<small>{l.instructor} · {l.vehicle ?? l.kind}</small></span>
          <small className={l.issues.length ? "work-danger" : ""}>{l.issues.length ? "Conflict" : l.status.replace("_"," ")}</small>
        </button>)}
      </div>
    </details>
    {!visible.length && <Empty>No lessons on this day.</Empty>}
    <dialog className="work-sheet" ref={dialog} aria-label={current ? "Lesson details" : "Book lesson"}
      onClose={() => setPanel(null)} onClick={e => {if (e.target === e.currentTarget) dialog.current?.close()}}>
      <div>
        <button aria-label="Close" onClick={() => dialog.current?.close()}><X size={19}/></button>
        {current ? <>
          <h2>{current.student}</h2>
          {updated && <p>{props.label} · {updated.time} · {updated.duration} min</p>}
          {updated && current.issues.length > 0 && <p className="work-danger">{current.issues.join(", ")}</p>}
          <dl>
            <dt>Instructor</dt><dd>{current.instructor}</dd><dt>Vehicle</dt><dd>{current.vehicle ?? "Unassigned"}</dd>
            <dt>Lesson</dt><dd>{current.kind} {current.price ? formatInr(current.price) : ""}</dd>
            <dt>Status</dt><dd>{current.status.replace("_"," ")} {current.late && "· late"}</dd>
            {current.pickup && <><dt>Pickup</dt><dd>{current.pickup}</dd></>}
          </dl>
          {original?.status === "scheduled" && <LessonActions lessonId={current.id} startsAtLocal={date + "T" + current.time} />}
          {(current.studentId || current.leadId) && <Link href={`/admin/students/${current.studentId ?? "enquiries/" + current.leadId}${returnToBoard(current.id)}`}>Open record</Link>}
        </> : panel && <><h2>Book lesson</h2><p>{props.label} · {rows.find(r => r.id === filter)?.name ?? "All resources"}</p>
          <BookForm {...props} slots={choices} initial={"time" in panel ? panel.time : undefined} /></>}
      </div>
    </dialog>
  </>
}
