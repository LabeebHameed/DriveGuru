import Link from "next/link"
import { IconSearch as SearchIcon } from "@tabler/icons-react"
import { pageBounds } from "../list"
import { initials } from "../students/profile-ui"
import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export { AddMenu } from "./add-menu"

/** Admin-only building blocks on top of the shared UI kit. Plain HTML + Tailwind, server-safe. */

export function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div className="admin-table overflow-x-auto rounded-2xl ring-1 ring-foreground/10">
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

export function StatCard({ label, value, hint, className, icon }: { icon?: React.ReactNode; label: string; value: React.ReactNode; hint?: React.ReactNode; className?: string }) {
  return (
    <Card data-stat="" size="sm" className={className}>
      <CardHeader>
        <CardTitle className="text-sm text-muted-foreground">{icon}{label}</CardTitle>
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-medium">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  )
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p role="status" className="admin-empty rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">{children}</p>
}

/** Class for a table row whose RowLink stretches over the whole row. */
export const ROW = "relative cursor-pointer hover:bg-muted/50"

/** The one link of a row: its ::after covers the row (give the <tr> the ROW class), so the whole row is clickable. */
export function RowLink({ href, className, children, person }: { person?: boolean; href: string; className?: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={cn("font-medium after:absolute after:inset-0 after:content-['']", className)}>
      {person && typeof children === "string" && (
        <span className="admin-initials" aria-hidden="true">{initials(children)}</span>
      )}
      {children}
    </Link>
  )
}

/** List-page toolbar: search (+ filter chips) on the left, the Add action on the right. */
export function Toolbar({ children, actions }: { children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="admin-toolbar flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">{children}</div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  )
}

/** GET search box (`?q=`). `keep` carries other query params (like the status filter) through the submit. */
export function SearchForm({ q, placeholder, keep }: { q?: string; placeholder: string; keep?: Record<string, string | undefined> }) {
  return (
    <form className="admin-search relative w-full max-w-xs" key={q} role="search">
      {Object.entries(keep ?? {}).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <button type="submit" aria-label="Search records" className="absolute inset-y-0 left-0 grid w-9 place-items-center rounded-full text-muted-foreground hover:text-foreground"><SearchIcon size={15} /></button>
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
    <div className="admin-filters">
      {options.map((o) => (
        <Link
          key={o.value}
          aria-current={o.value === active ? "true" : undefined}
          href={hrefFor(o.value)}
          className={cn("rounded-full px-3 py-1 text-sm", o.value === active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}
        >
          {o.label}
        </Link>
      ))}
    </div>
  )
}

/** The same filtered result supplies both the page slice and its navigation. */
export function recordPage(total: number, requested: string | undefined, href: string) {
  const { start, end, current, pages } = pageBounds(total, requested)
  const link = (page: number) => href + (href.includes("?") ? "&" : "?") + "page=" + page
  const controls = pages > 1 ? (
    <nav className="admin-pagination" aria-label="Record pages">
      <span>{start + 1}–{end} of {total}</span>
      {current > 1 && <Link className={buttonVariants({ size: "sm", variant: "outline" })} href={link(current - 1)}>Previous</Link>}
      {current < pages && <Link className={buttonVariants({ size: "sm", variant: "outline" })} href={link(current + 1)}>Next</Link>}
    </nav>
  ) : null
  return { start, end, controls }
}
