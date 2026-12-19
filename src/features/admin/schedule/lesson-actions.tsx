"use client"

import { useActionState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { lessonAction } from "./actions"

/** Move / cancel / complete / no-show for one lesson. */
export function LessonActions({ lessonId, startsAtLocal }: { lessonId: string; startsAtLocal: string }) {
  const [state, formAction, pending] = useActionState(lessonAction, {})
  return (
    <form action={formAction} className="flex flex-col gap-1">
      <input type="hidden" name="lessonId" value={lessonId} />
      <div className="flex flex-wrap items-center gap-1">
        <Button type="submit" name="intent" value="complete" variant="secondary" size="xs" disabled={pending}>
          Complete
        </Button>
        <Button type="submit" name="intent" value="no_show" variant="outline" size="xs" disabled={pending}>
          No-show
        </Button>
        <Button type="submit" name="intent" value="cancel" variant="destructive" size="xs" disabled={pending}>
          Cancel
        </Button>
        <details className="relative">
          <summary className="inline-flex h-6 cursor-pointer list-none items-center rounded-4xl border border-border bg-input/30 px-2.5 text-xs font-medium hover:bg-input/50">Move</summary>
          <div className="absolute right-0 z-10 mt-1 flex w-64 flex-col gap-2 rounded-2xl bg-popover p-3 shadow-lg ring-1 ring-foreground/10">
            <Input type="datetime-local" name="startsAt" step={900} defaultValue={startsAtLocal} />
            <Button type="submit" name="intent" value="move" size="sm" disabled={pending}>
              Move lesson
            </Button>
          </div>
        </details>
      </div>
      {state.message ? <p className={state.ok ? "text-xs text-muted-foreground" : "max-w-56 text-xs text-destructive"}>{state.message}</p> : null}
    </form>
  )
}
