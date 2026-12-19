import Link from "next/link"
import { ChevronDownIcon, SearchIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

/** Admin-only building blocks on top of the shared UI kit. Plain HTML + Tailwind, server-safe. */

export function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div className="overflow-x-auto rounded-2xl ring-1 ring-foreground/10">
      <table className={cn("w-full text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-medium [&_th]:text-muted-foreground [&_thead]:bg-muted/50 [&_tbody_tr]:border-t", className)} {...props} />
    </div>
  )
}

const control =
  "w-full min-w-0 rounded-2xl border border-input bg-input/30 px-3 py-1.5 text-sm outline-none focus-visible:border-ring disabled:opacity-50"

export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return <select className={cn(control, "h-9", className)} {...props} />
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(control, "min-h-20", className)} {...props} />
}

export function StatCard({ label, value, hint, className }: { label: string; value: React.ReactNode; hint?: React.ReactNode; className?: string }) {
  return (
    <Card size="sm" className={className}>
      <CardHeader>
        <CardTitle className="text-sm text-muted-foreground">{label}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-semibold tabular-nums">{value}</div>
        {hint ? <div className="mt-1 text-xs text-muted-foreground">{hint}</div> : null}
      </CardContent>
    </Card>
  )
}

export function Section({ title, actions, children, className }: { title: string; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("flex flex-col gap-3", className)}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  )
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">{children}</p>
}

/** Class for a table row whose RowLink stretches over the whole row. */
export const ROW = "relative cursor-pointer hover:bg-muted/50"

/** The one link of a row: its ::after covers the row (give the <tr> the ROW class), so the whole row is clickable. */
export function RowLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={cn("font-medium after:absolute after:inset-0 after:content-['']", className)}>
      {children}
    </Link>
  )
}

/** List-page toolbar: search (+ filter chips) on the left, the Add action on the right. */
export function Toolbar({ children, actions }: { children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">{children}</div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  )
}

/** GET search box (`?q=`). `keep` carries other query params (like the status filter) through the submit. */
export function SearchForm({ q, placeholder, keep }: { q?: string; placeholder: string; keep?: Record<string, string | undefined> }) {
  return (
    <form className="relative w-full max-w-xs">
      {Object.entries(keep ?? {}).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        name="q"
        type="search"
        defaultValue={q}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-9 w-full rounded-2xl border border-input bg-input/30 pr-3 pl-9 text-sm outline-none focus-visible:border-ring"
      />
    </form>
  )
}

/** Pill links for a `?status=` style filter. */
export function FilterChips({ options, active, hrefFor }: { options: { value: string; label: string }[]; active: string; hrefFor: (value: string) => string }) {
  return (
    <div className="flex flex-wrap gap-1">
      {options.map((o) => (
        <Link
          key={o.value}
          href={hrefFor(o.value)}
          className={cn("rounded-full px-3 py-1 text-sm", o.value === active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}
        >
          {o.label}
        </Link>
      ))}
    </div>
  )
}

/** A button that opens a small menu of links (no client JS: a <details>). */
export function AddMenu({ label, items }: { label: string; items: { href: string; label: string; hint?: string }[] }) {
  return (
    <details className="group relative">
      <summary className={cn(buttonVariants(), "cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden")}>
        {label}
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
