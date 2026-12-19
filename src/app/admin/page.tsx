import Link from "next/link";
import { headers } from "next/headers";
import { AlertTriangleIcon, DownloadIcon } from "lucide-react";
import { AdminShell } from "@/components/shell/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getDashboard } from "@/features/admin/queries";
import { createShareAction } from "@/features/admin/reports/actions";
import { getMetrics } from "@/features/admin/reports/metrics";
import { parseRange, RANGES, RANGE_LABEL } from "@/features/admin/reports/range";
import { ReportView } from "@/features/admin/reports/report-view";
import { pick } from "@/features/admin/list";
import { VehicleReports } from "@/features/admin/fleet/vehicle-reports";
import { Empty, FilterChips, Section, StatCard } from "@/features/admin/ui";
import { formatDate, formatInr, formatTime, formatYmd } from "@/lib/format";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

const STATUS_LABEL = { scheduled: "Scheduled", completed: "Done", cancelled: "Cancelled", no_show: "No-show" } as const;

export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("admin");
  const sp = await searchParams;
  const range = parseRange(pick(sp.range), "month");
  const share = pick(sp.share);
  const [d, m] = await Promise.all([getDashboard(), getMetrics(range)]);

  let shareUrl: string | null = null;
  if (share) {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
    const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
    shareUrl = `${proto}://${host}/share/${share}`;
  }

  return (
    <AdminShell title="Today at a glance">
      <div className="flex flex-col gap-8">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard
            label="Lessons today"
            value={d.lessonsToday.total}
            hint={
              Object.entries(d.lessonsToday.byStatus)
                .map(([s, n]) => `${n} ${STATUS_LABEL[s as keyof typeof STATUS_LABEL].toLowerCase()}`)
                .join(" · ") || "None booked"
            }
          />
          <StatCard label="Collected today" value={formatInr(d.collectedTodayInr)} hint={`${formatInr(d.collectedMonthInr)} this month`} />
          <StatCard label="Outstanding" value={formatInr(d.outstandingInr)} hint={<Link href="/admin/students?status=dues" className="underline-offset-4 hover:underline">See who owes</Link>} />
          <StatCard
            label="New enquiries"
            value={d.newEnquiries}
            hint={
              <Link href="/admin/students?status=enquiries" className="underline-offset-4 hover:underline">
                {d.followUps.length} follow-up{d.followUps.length === 1 ? "" : "s"} due
              </Link>
            }
          />
        </div>

        <div className="grid gap-8 lg:grid-cols-2">
          <Section title="Alerts">
            {d.alerts.length === 0 ? (
              <Empty>All clear. Nothing needs attention.</Empty>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {d.alerts.map((a, i) => (
                  <li key={i}>
                    <Link href={a.href} className="flex items-start gap-2 rounded-xl px-3 py-2 text-sm ring-1 ring-foreground/10 hover:bg-muted">
                      <AlertTriangleIcon className={a.urgent ? "mt-0.5 size-4 shrink-0 text-destructive" : "mt-0.5 size-4 shrink-0 text-muted-foreground"} />
                      {a.text}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <div className="flex flex-col gap-8">
            <Section title="Next lessons" actions={<Link href="/admin/schedule" className="text-xs text-muted-foreground underline-offset-4 hover:underline">Schedule</Link>}>
              {d.nextLessons.length === 0 ? (
                <Empty>No upcoming lessons.</Empty>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {d.nextLessons.map((l) => (
                    <li key={l.id} className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm ring-1 ring-foreground/10">
                      <span>{l.who} <span className="text-muted-foreground">with {l.instructor}</span></span>
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <Badge variant="outline">{l.kind.replace("_", " ")}</Badge>
                        {formatDate(l.startsAt)}, {formatTime(l.startsAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title="Follow-ups due" actions={<Link href="/admin/students?status=enquiries" className="text-xs text-muted-foreground underline-offset-4 hover:underline">Enquiries</Link>}>
              {d.followUps.length === 0 ? (
                <Empty>No follow-ups due.</Empty>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {d.followUps.map((f) => (
                    <li key={f.id}>
                      <Link href={`/admin/students/enquiries/${f.id}`} className="flex justify-between rounded-xl px-3 py-2 text-sm ring-1 ring-foreground/10 hover:bg-muted">
                        <span>{f.name}</span>
                        <span className="text-muted-foreground">{formatYmd(f.followUpOn)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>
        </div>

        <Section title="Vehicle bills and repairs" actions={<Link href="/admin/vehicles" className="text-xs text-muted-foreground underline-offset-4 hover:underline">Vehicles</Link>}>
          <VehicleReports />
        </Section>

        <div id="reports" className="scroll-mt-20">
          <Section
            title="Reports"
            actions={
              <div className="flex items-center gap-2">
                <a href={`/api/admin/reports/csv?range=${range}`} download>
                  <Button type="button" variant="outline" size="sm">
                    <DownloadIcon />
                    Download CSV
                  </Button>
                </a>
                <form action={createShareAction}>
                  <input type="hidden" name="range" value={range} />
                  <Button type="submit" size="sm">Share link</Button>
                </form>
              </div>
            }
          >
            <div className="flex items-center gap-3">
              <FilterChips options={RANGES.map((r) => ({ value: r, label: RANGE_LABEL[r] }))} active={range} hrefFor={(r) => `/admin?range=${r}#reports`} />
              <span className="text-xs text-muted-foreground">{m.label}</span>
            </div>

            {shareUrl ? (
              <Section title="Share link (read-only, expires in 7 days)">
                <input readOnly value={shareUrl} className="w-full rounded-2xl border border-input bg-input/30 px-3 py-2 text-sm" />
              </Section>
            ) : null}

            <ReportView m={m} />
          </Section>
        </div>
      </div>
    </AdminShell>
  );
}
