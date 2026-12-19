"use client"

import { useActionState, useState } from "react"
import { Button } from "@/components/ui/button"
import { Empty, Select } from "@/features/admin/ui"
import { bookLessonAction } from "./actions"
import { clock, type Opening } from "./openings"
import type { DaySchedule } from "./queries"

export type BookingOptions = Pick<DaySchedule, "instructors" | "vehicles" | "enrollments"> & {
  date: string
  slots: Opening[]
}

export function BookForm({ date, slots, enrollments, instructors, vehicles, initial }: BookingOptions & { initial?: number }) {
  const [state, formAction, pending] = useActionState(bookLessonAction, {})
  const [time, setTime] = useState(initial ?? slots[0]?.start ?? 0)
  const [learner, setLearner] = useState("")
  const available = slots.filter(s => s.start === time)
  const choices = enrollments.filter(e => available.some(s => s.duration === e.minutes && s.type === e.type))
  const enrolled = enrollments.length === 1 ? choices[0] : choices.find(e => e.id === learner)
  const matched = available.find(s => s.type === enrolled?.type && s.duration === enrolled.minutes)
  if (state.ok) return <p role="status" className="work-success">{state.message}</p>
  if (!slots.length) return <Empty>No openings on this date. Choose another day or resource.</Empty>
  return (
    <form action={formAction} className="booking-form">
      <input type="hidden" name="date" value={date} />
      <label>Start time · {date}
        <Select name="time" value={clock(time)} onChange={event => {
          const [h=0,m=0] = event.target.value.split(":").map(Number)
          setTime(h * 60 + m)
          setLearner("")
        }}>
          {[...new Set(slots.map(s => s.start))].map(n => <option key={n}>{clock(n)}</option>)}
        </Select>
      </label>
      <label>Learner
        <Select name="enrollmentId" required value={enrolled?.id ?? ""} onChange={event => setLearner(event.target.value)}>
          <option value="" disabled>Choose a learner</option>
          {choices.map(e => <option key={e.id} value={e.id}>{e.student} · {e.course} · {e.minutes} min</option>)}
        </Select>
      </label>
      {matched && enrolled && <ResourceFields key={learner + time} slot={matched} enrolled={enrolled} instructors={instructors} vehicles={vehicles} />}
      {state.message && <p role="alert" className="text-destructive">{state.message}</p>}
      <Button type="submit" disabled={pending}>{pending ? "Booking…" : "Book lesson"}</Button>
    </form>
  )
}

function ResourceFields({slot, enrolled, instructors, vehicles}: Pick<BookingOptions, "instructors" | "vehicles"> & {
  slot: Opening
  enrolled: DaySchedule["enrollments"][number]
}) {
  const [instructor, setInstructor] = useState(slot.instructors.find(id => id === enrolled.instructorId) ?? slot.instructors[0])
  const [vehicle, setVehicle] = useState(slot.vehicles.find(id => id === enrolled.vehicleId) ?? slot.vehicles[0])
  return <>
    <label>Instructor
      <Select name="instructorId" value={instructor} onChange={e => setInstructor(e.target.value)} required>
        {instructors.filter(i => slot.instructors.includes(i.id)).map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
      </Select>
    </label>
    <label>Vehicle
      <Select name="vehicleId" value={vehicle} onChange={e => setVehicle(e.target.value)} required>
        {vehicles.filter(v => slot.vehicles.includes(v.id)).map(v => <option key={v.id} value={v.id}>{v.name} · {v.regNumber}</option>)}
      </Select>
    </label>
  </>
}
