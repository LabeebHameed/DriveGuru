"use client"

import { useActionState, useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/features/admin/ui"
import { bookLessonAction } from "./actions"

type Option = { id: string; label: string }
type Slot = { startsAt: string; instructorId: string; instructorName: string; label?: string; route?: { id: string; car: string; ridersBefore: number }; newRoute?: true }

const hhmm = (iso: string) => {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`
}

/** Times a route can take (car lessons): where the lesson would go, from the same availability the learner app uses. */
function useSlots(enrollmentId: string, date: string) {
  const [slots, setSlots] = useState<Slot[] | null>(null)
  useEffect(() => {
    if (!enrollmentId || !date) return
    let live = true
    fetch(`/api/availability?date=${date}&enrollmentId=${enrollmentId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { slots: Slot[] } | null) => live && setSlots(j ? j.slots : null))
      .catch(() => live && setSlots(null))
    return () => {
      live = false
    }
  }, [enrollmentId, date])
  return enrollmentId && date ? slots : null
}

/** Book a lesson for a learner. Conflicts come back as a message instead of silently failing. */
export function BookForm({ enrollments, instructors, vehicles, date }: { enrollments: Option[]; instructors: Option[]; vehicles: Option[]; date: string }) {
  const [state, formAction, pending] = useActionState(bookLessonAction, {})
  const [enrollmentId, setEnrollmentId] = useState("")
  const [day, setDay] = useState(date)
  const [time, setTime] = useState("07:00")
  const slots = useSlots(enrollmentId, day)
  // One chip per time and route: several instructors can drive the same turn, the route decides the car.
  const chips = slots ? [...new Map(slots.map((s) => [`${s.startsAt}|${s.route?.id ?? s.label}`, s])).values()] : []
  return (
    <form action={formAction} className="grid gap-3 rounded-2xl p-4 ring-1 ring-foreground/10 md:grid-cols-6">
      <label className="flex flex-col gap-1 text-xs text-muted-foreground md:col-span-2">
        Learner
        <Select name="enrollmentId" required value={enrollmentId} onChange={(e) => setEnrollmentId(e.target.value)}>
          <option value="" disabled>
            Pick a learner
          </option>
          {enrollments.map((e) => (
            <option key={e.id} value={e.id}>
              {e.label}
            </option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        Date
        <Input type="date" name="date" required value={day} onChange={(e) => setDay(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        Time
        <Input type="time" name="time" required step={900} min="06:00" max="19:45" value={time} onChange={(e) => setTime(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        Instructor
        <Select name="instructorId" defaultValue="">
          <option value="">Route&apos;s or learner&apos;s own</option>
          {instructors.map((i) => (
            <option key={i.id} value={i.id}>
              {i.label}
            </option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        Vehicle
        <Select name="vehicleId" defaultValue="">
          <option value="">Automatic (route&apos;s car)</option>
          {vehicles.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </Select>
      </label>
      {slots ? (
        <div className="flex flex-col gap-1.5 md:col-span-6">
          <p className="text-xs text-muted-foreground">
            {chips.length ? "Times a route can take (the car is decided by the route):" : "No route can take this learner that day."}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {chips.slice(0, 24).map((c) => (
              <button
                key={`${c.startsAt}|${c.route?.id ?? c.label}`}
                type="button"
                onClick={() => setTime(hhmm(c.startsAt))}
                className={`rounded-full px-2.5 py-1 text-xs ring-1 ring-foreground/10 hover:bg-muted ${hhmm(c.startsAt) === time ? "bg-muted font-medium" : ""}`}
              >
                {hhmm(c.startsAt)} · {c.label ?? (c.route ? `${c.route.car} · joins route of ${c.route.ridersBefore}` : "new route")}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-3 md:col-span-6">
        <Button type="submit" disabled={pending}>
          {pending ? "Booking…" : "Book lesson"}
        </Button>
        {state.message ? <p className={state.ok ? "text-sm text-muted-foreground" : "text-sm text-destructive"}>{state.message}</p> : null}
      </div>
    </form>
  )
}
