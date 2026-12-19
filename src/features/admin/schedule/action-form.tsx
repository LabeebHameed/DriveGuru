"use client"

import { useActionState } from "react"
import { Button } from "@/components/ui/button"
import type { ActionState } from "./actions"

/** A one-button form around a server action, with the result message underneath. */
export function ActionForm({
  action,
  fields = {},
  label,
  variant = "outline",
  size = "sm",
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>
  fields?: Record<string, string>
  label: string
  variant?: "default" | "outline" | "secondary" | "destructive" | "ghost"
  size?: "xs" | "sm" | "default"
}) {
  const [state, formAction, pending] = useActionState(action, {})
  return (
    <form action={formAction} className="flex flex-col items-start gap-1">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Button type="submit" variant={variant} size={size} disabled={pending}>
        {pending ? "Working…" : label}
      </Button>
      {state.message ? <p role={state.ok ? "status" : "alert"} className={state.ok ? "max-w-64 text-xs text-muted-foreground" : "max-w-64 text-xs text-destructive"}>{state.message}</p> : null}
    </form>
  )
}
