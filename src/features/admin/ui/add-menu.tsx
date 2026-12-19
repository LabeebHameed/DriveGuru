"use client"

import Link from "next/link"
import { useEffect, useRef } from "react"
import { IconPlus as Plus, IconChevronDown as ChevronDownIcon } from "@tabler/icons-react"
import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"

export function AddMenu({ label, items }: { label: string; items: { href: string; label: string; hint?: string }[] }) {
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) ref.current.open = false
    }
    document.addEventListener("pointerdown", dismiss)
    return () => document.removeEventListener("pointerdown", dismiss)
  }, [])

  return (
    <details ref={ref} className="group relative" onKeyDown={e => {
      if (e.key === "Escape") {
        e.currentTarget.open = false
        e.currentTarget.querySelector("summary")?.focus()
      }
    }} onBlur={e => {
      if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false
    }}>
      <summary className={cn(buttonVariants(), "cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden")}>
        <Plus />{label}
        <ChevronDownIcon className="size-4 transition-transform group-open:rotate-180" />
      </summary>
      <div className="absolute right-0 z-10 mt-1 flex w-60 flex-col gap-0.5 rounded-2xl bg-popover p-1.5 text-popover-foreground shadow-md ring-1 ring-foreground/10">
        {items.map((i) => (
          <Link key={i.href} href={i.href} className="flex flex-col rounded-xl px-3 py-2 text-sm hover:bg-muted">
            <span className="font-medium">{i.label}</span>
            {i.hint ? <span className="text-xs text-muted-foreground">{i.hint}</span> : null}
          </Link>
        ))}
      </div>
    </details>
  )
}
