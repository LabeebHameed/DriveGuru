import { and, eq, gt } from "drizzle-orm";
import { getDb } from "@/db/client";
import { reportShares } from "@/db/schema";
import { listInvoices } from "@/features/admin/billing/queries";
import { PrintButton } from "@/features/admin/billing/print-button";
import { Office } from "@/features/admin/reports/office";
import { ShareTools } from "@/features/admin/reports/share-tools";
import { headers } from "next/headers";
import { IconDownload as DownloadIcon } from "@tabler/icons-react";
import { AdminShell } from "@/components/shell/admin-shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { createShareAction } from "@/features/admin/reports/actions";
import { getMetrics } from "@/features/admin/reports/metrics";
import { parseRange, RANGES, RANGE_LABEL } from "@/features/admin/reports/range";
import { VehicleReports } from "@/features/admin/fleet/vehicle-reports";
import { ReportView } from "@/features/admin/reports/report-view";
import { pick } from "@/features/admin/list";
import { FilterChips, Section } from "@/features/admin/ui";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "Reports" };
export const dynamic = "force-dynamic";


export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireRole("admin");
  const sp = await searchParams;
  const range = parseRange(pick(sp.range), "month");
  const share = pick(sp.share);
  const rows = listInvoices();
  const m = await getMetrics(range, new Date(), rows);
  const [link] = share ? await (await getDb()).select({ snapshot: reportShares.snapshot }).from(reportShares)
    .where(and(eq(reportShares.token, share), eq(reportShares.createdById, session.sub), eq(reportShares.range, range), gt(reportShares.expiresAt, new Date()))) : [];

  let shareUrl: string | null = null;
  if (link?.snapshot) {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
    const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
    shareUrl = `${proto}://${host}/share/${share}`;
  }

  return (
    <AdminShell
      title="Reports"
      actions={
        <>
          <PrintButton label="Print / PDF" />
          <a href={`/api/admin/reports/csv?range=${range}`} download className={buttonVariants({ variant: "outline", size: "sm" })}>
            <DownloadIcon />
            Download CSV
          </a>
          <form action={createShareAction}>
            <input type="hidden" name="range" value={range} />
            <Button type="submit" size="sm">Share link</Button>
          </form>
        </>
      }
    >
      <div id="reports" className="flex scroll-mt-24 flex-col gap-8">
        <div className="report-controls flex flex-wrap items-center gap-3">
          <FilterChips options={RANGES.map(r => ({ value: r, label: RANGE_LABEL[r] }))} active={range} hrefFor={r => `/admin/reports?range=${r}`} />
          <span className="text-xs text-muted-foreground">{m.label} · IST</span>
          <a className="ml-auto text-sm underline underline-offset-4" href="#office">Balances &amp; payroll ↓</a>
        </div>
        <h1 className="hidden print:block">FirstGear Driving School · {m.label}</h1>
        {shareUrl && link?.snapshot && <ShareTools url={shareUrl} label={link.snapshot.label} />}
        <ReportView m={m} />
        <Office rows={await rows} start={m.start} end={m.end} />
        <Section className="report-private" title="Vehicle reports"><VehicleReports /></Section>
      </div>
    </AdminShell>
  );
}
