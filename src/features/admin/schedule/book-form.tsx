"use client"

import { useActionState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/features/admin/ui"
import { bookLessonAction } from "./actions"

type Option = { id: string; label: string }

/** Book a lesson for a learner. Conflicts come back as a message instead of silently failing. */
export function BookForm({ enrollments, instructors, vehicles, date }: { enrollments: Option[]; instructors: Option[]; vehicles: Option[]; date: string }) {
  const [state, formAction, pending] = useActionState(bookLessonAction, {})
  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
      <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-medium text-ink-2 sm:col-span-2">
        Learner
        <Select name="enrollmentId" required defaultValue="">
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
      <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-medium text-ink-2">
        Date
        <Input type="date" name="date" required defaultValue={date} />
      </label>
      <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-medium text-ink-2">
        Time
        <Input type="time" name="time" required step={900} min="06:00" max="19:45" defaultValue="07:00" />
      </label>
      <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-medium text-ink-2">
        Instructor
        <Select name="instructorId" defaultValue="">
          <option value="">Learner&apos;s own</option>
          {instructors.map((i) => (
            <option key={i.id} value={i.id}>
              {i.label}
            </option>
          ))}
        </Select>
      </label>
      <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-medium text-ink-2">
        Vehicle
        <Select name="vehicleId" defaultValue="">
          <option value="">Learner&apos;s own</option>
          {vehicles.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
            </option>
          ))}
        </Select>
      </label>
      <div className="flex flex-wrap items-center gap-3 col-span-full">
        <Button type="submit" disabled={pending}>
          {pending ? "Booking…" : "Book lesson"}
        </Button>
        {state.message ? <p className={state.ok ? "text-sm text-muted-foreground" : "text-sm text-destructive"}>{state.message}</p> : null}
      </div>
    </form>
  )
}
