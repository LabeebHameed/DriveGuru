import Link from "next/link"
import { ChevronDownIcon, SearchIcon, Plus, type LucideIcon, ArrowRight } from "lucide-react"
import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"
import { initials } from "../students/profile-ui"

/** Admin-only building blocks on top of the shared UI kit. Plain HTML + Tailwind, server-safe. */

export function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div className="min-w-0 overflow-x-auto rounded-lg border border-border/80 bg-card">
      <table className={cn("w-full text-sm tabular-nums [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2 [&_th:not(.text-right)]:text-left [&_th]:text-xs [&_th]:font-medium [&_th]:text-muted-foreground [&_thead]:border-b [&_thead]:border-border/80 [&_thead]:bg-muted/60 [&_tbody_tr]:border-t [&_tbody_tr]:border-border/60", className)} {...props} />
    </div>
  )
}

const control =
  "w-full min-w-0 rounded-lg border border-input bg-card px-3 py-1.5 text-sm outline-none focus-visible:border-ring disabled:opacity-50"

export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return <select className={cn(control, "h-9", className)} {...props} />
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea className={cn(control, "min-h-20", className)} {...props} />
}

export function Summary({ children, columns = 4 }: { children: React.ReactNode; columns?: 3 | 4 }) {
  return (
    <div data-columns={columns} className={cn("admin-summary grid gap-px overflow-hidden rounded-lg border bg-border tabular-nums",
      columns === 3 ? "sm:grid-cols-3" : "grid-cols-2 xl:grid-cols-4")}>
      {children}
    </div>
  )
}

export function StatCard({ icon: Icon, label, value, hint, href, className }: {
  icon: LucideIcon; label: string; value: React.ReactNode; hint?: React.ReactNode; href?: string; className?: string
}) {
  const content = (
    <>
      <span className="admin-metric-label flex items-center gap-2 text-xs font-medium sm:text-sm">
        <span className="metric-icon grid size-7 shrink-0 place-items-center rounded-lg"><Icon size={16}/></span>
        {label}
      </span>
      <strong className="admin-metric-value mt-0.5 text-2xl font-semibold tracking-tight wrap-anywhere sm:text-3xl">{value}</strong>
      {hint != null && <span className="admin-metric-note text-xs text-muted-foreground group-hover:text-primary sm:text-[13px]">
        {hint} {href && <ArrowRight className="inline size-3.5"/>}
      </span>}
    </>
  )
  const style = cn("group flex min-w-0 flex-col items-start gap-0.5 bg-card px-3 py-2.5 sm:px-4 sm:py-3", className)
  return href ? <Link href={href} className={cn(style, "hover:bg-muted focus-visible:z-10")}>{content}</Link> : <div className={style}>{content}</div>
}

export function Section({ title, actions, children, className }: { title: string; actions?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-3", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="admin-section-title text-[17px] font-semibold tracking-tight text-foreground">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  )
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-border bg-card/50 p-6 text-center text-sm text-muted-foreground">{children}</p>
}

/** Class for a table row whose RowLink stretches over the whole row. */
export const ROW = "relative cursor-pointer hover:bg-secondary/60 focus-within:bg-secondary"

/** The one link of a row: its ::after covers the row (give the <tr> the ROW class), so the whole row is clickable. */
export function RowLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2 font-medium after:absolute after:inset-0 after:content-['']", className)}>
      {typeof children === "string" && !href.startsWith("/admin/vehicles") &&
        <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-md bg-secondary text-xs text-secondary-foreground">{initials(children)}</span>}
      {children}
    </Link>
  )
}

/** List-page toolbar: search (+ filter chips) on the left, the Add action on the right. */
export function Toolbar({ children, actions }: { children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="admin-list-toolbar">
      {actions ? <div className="admin-list-search">{actions}</div> : null}
      <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

/** GET search box (`?q=`). `keep` carries other query params (like the status filter) through the submit. */
export function SearchForm({ q, placeholder, keep }: { q?: string; placeholder: string; keep?: Record<string, string | undefined> }) {
  return (
    <form className="relative w-full sm:max-w-xs">
      {Object.entries(keep ?? {}).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        name="q"
        type="search"
        defaultValue={q}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-10 w-full rounded-lg border border-border/70 bg-card pr-3 pl-9 text-sm outline-none focus-visible:border-ring"
      />
    </form>
  )
}

/** Pill links for a `?status=` style filter. */
export function FilterChips({ options, active, hrefFor }: { options: { value: string; label: string }[]; active: string; hrefFor: (value: string) => string }) {
  return (
    <div className="admin-filter-chips flex flex-wrap gap-0.5">
      {options.map((o) => (
        <Link
          key={o.value}
          href={hrefFor(o.value)}
          aria-current={o.value === active ? "page" : undefined}
          className={cn("inline-flex min-h-9 items-center rounded-md px-2.5 text-[13px] font-medium", o.value === active ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-muted")}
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
    <details className="group relative z-30">
      <summary className={cn(buttonVariants(), "cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden")}>
        <Plus size={16}/> {label}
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
