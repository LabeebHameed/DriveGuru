import { CATEGORIES, CATEGORY_LABEL, METHOD_LABEL, METHODS } from "@/features/admin/billing/labels";
import { CalendarCheck, Receipt, Wallet, Clock3 } from "lucide-react";
import { Empty, Section, Summary, StatCard, Table } from "@/features/admin/ui";
import { formatInr } from "@/lib/format";
import type { Metrics } from "./metrics";

/** Horizontal bars drawn with plain divs. */
function Bars({ rows }: { rows: { label: string; value: number; display?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="flex grow flex-col gap-4 rounded-2xl border border-border/80 bg-card p-5">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[1fr_auto] sm:grid-cols-[minmax(6rem,1fr)_1.2fr_auto] items-center gap-3 text-sm">
          <span className="wrap-anywhere text-muted-foreground">{r.label}</span>
          <div className="col-span-2 row-start-2 h-2 overflow-hidden sm:col-span-1 sm:row-auto rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
          <span className="min-w-16 text-right font-medium tabular-nums">{r.display ?? formatInr(r.value)}</span>
        </div>
      ))}
    </div>
  );
}

const pct = (v: number | null) => (v == null ? "n/a" : `${v}%`);

/** The owner's numbers. Server-rendered, no interactivity, so the same view serves the dashboard reports section and the public share page. */
export function ReportView({ m }: { m: Metrics }) {
  const collectedRatio = m.billedInr > 0 ? Math.round((m.collectedInr / m.billedInr) * 100) : null;
  return (
    <div className="flex flex-col gap-5">
      <Summary>
        <StatCard icon={Wallet} label="Collected" value={formatInr(m.incomeInr)} hint={m.label}/>
        <StatCard icon={Receipt} label="Billed" value={formatInr(m.billedInr)} hint={collectedRatio == null ? null : `${collectedRatio}% collected`}/>
        <StatCard icon={Clock3} label="Outstanding dues" value={formatInr(m.outstandingInr)} hint="All unpaid invoices"/>
        <StatCard icon={CalendarCheck} label="Lessons delivered" value={m.lessonsDelivered} hint={m.label}/>
      </Summary>
      <div className="rounded-2xl border bg-card">
        <dl className="grid grid-cols-1 divide-y divide-border/80 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="px-5 py-4">
            <dt className="text-xs font-medium text-muted-foreground">First-try pass rate</dt>
            <dd className="mt-1.5 text-xl font-semibold tracking-[-0.02em] tabular-nums">{pct(m.passRate.pct)}</dd>
            <dd className="mt-1 text-xs text-muted-foreground">{m.passRate.passedFirstTry} of {m.passRate.tookTest} who took the test</dd>
          </div>
          <div className="px-5 py-4">
            <dt className="text-xs font-medium text-muted-foreground">Enquiry conversion</dt>
            <dd className="mt-1.5 text-xl font-semibold tracking-[-0.02em] tabular-nums">{pct(m.enquiries.ratePct)}</dd>
            <dd className="mt-1 text-xs text-muted-foreground">{m.enquiries.converted} of {m.enquiries.created} enquiries</dd>
          </div>
          <div className="px-5 py-4">
            <dt className="text-xs font-medium text-muted-foreground">New learners</dt>
            <dd className="mt-1.5 text-xl font-semibold tracking-[-0.02em] tabular-nums">{m.newLearners}</dd>
          </div>
        </dl>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section title="Billed vs collected">
          <Bars rows={[{ label: "Billed", value: m.billedInr }, { label: "Collected", value: m.collectedInr }]} />
        </Section>
        <Section title="Income by method">
          <Bars rows={METHODS.map((k) => ({ label: METHOD_LABEL[k], value: m.byMethod[k] }))} />
        </Section>
        <Section title="Income by category">
          <Bars rows={CATEGORIES.map((c) => ({ label: CATEGORY_LABEL[c], value: m.byCategory[c] }))} />
        </Section>
        <Section title="Income per course">
          {m.perCourse.length === 0 ? <Empty>No payments in this period.</Empty> : <Bars rows={m.perCourse.map((c) => ({ label: c.name, value: c.amountInr }))} />}
        </Section>
      </div>

      <Section title="Vehicle running cost">
        {m.vehicles.length === 0 ? (
          <Empty>No vehicles.</Empty>
        ) : (
          <Table>
            <thead>
              <tr><th>Vehicle</th><th className="text-right">Fuel</th><th className="text-right">Service</th><th className="text-right">Repairs</th><th className="text-right">Total</th><th className="text-right">Lessons</th><th className="text-right">Cost / lesson</th></tr>
            </thead>
            <tbody>
              {m.vehicles.map((v) => (
                <tr key={v.id}>
                  <td>{v.name} <span className="text-xs text-muted-foreground">{v.regNumber}</span></td>
                  <td className="text-right tabular-nums">{formatInr(v.fuelInr)}</td>
                  <td className="text-right tabular-nums">{formatInr(v.serviceInr)}</td>
                  <td className="text-right tabular-nums">{formatInr(v.repairInr)}</td>
                  <td className="text-right tabular-nums">{formatInr(v.totalInr)}</td>
                  <td className="text-right tabular-nums">{v.lessons}</td>
                  <td className="text-right tabular-nums">{v.costPerLessonInr == null ? "n/a" : formatInr(v.costPerLessonInr)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Section>

      <Section title="Enquiries by source">
        {m.enquiries.bySource.length === 0 ? (
          <Empty>No enquiries in this period.</Empty>
        ) : (
          <Bars rows={m.enquiries.bySource.map((s) => ({ label: s.source.replace("_", " "), value: s.created, display: `${s.converted}/${s.created} won` }))} />
        )}
      </Section>
    </div>
  );
}
