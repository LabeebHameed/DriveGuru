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
  await requireRole("admin");
  const sp = await searchParams;
  const range = parseRange(pick(sp.range), "month");
  const share = pick(sp.share);
  const m = await getMetrics(range);

  let shareUrl: string | null = null;
  if (share) {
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
        <div className="flex flex-wrap items-center gap-3">
          <FilterChips options={RANGES.map(r => ({ value: r, label: RANGE_LABEL[r] }))} active={range} hrefFor={r => `/admin/reports?range=${r}`} />
          <span className="text-xs text-muted-foreground">{m.label}</span>
        </div>
        {shareUrl && (
          <Section title="Read-only share link · expires in 7 days">
            <input aria-label="Share link" readOnly value={shareUrl} className="w-full rounded-2xl border border-input px-3 py-2 text-sm" />
          </Section>
        )}
        <ReportView m={m} />
        <Section title="Vehicle reports"><VehicleReports /></Section>
      </div>
    </AdminShell>
  );
}
