import { and, eq, gt } from "drizzle-orm";
import { getDb } from "@/db/client";
import { reportShares } from "@/db/schema";
import { PrintButton } from "@/features/admin/billing/print-button";
import { getMetrics } from "@/features/admin/reports/metrics";
import { isRange } from "@/features/admin/reports/range";
import { ReportView } from "@/features/admin/reports/report-view";

export const metadata = { title: "Shared report", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Public, read-only. The token is the only credential, so an unknown or expired one shows the same message. */
export default async function SharedReportPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = await getDb();
  const [share] = await db
    .select()
    .from(reportShares)
    .where(and(eq(reportShares.token, token), gt(reportShares.expiresAt, new Date())));

  if (!share || !isRange(share.range)) {
    return (
      <main className="mx-auto flex min-h-svh max-w-md flex-col items-center justify-center gap-2 p-6 text-center">
        <h1 className="text-lg font-semibold">This link is not valid</h1>
        <p className="text-sm text-muted-foreground">It has expired or never existed. Ask the school for a fresh one.</p>
      </main>
    );
  }

  const m = share.snapshot ?? await getMetrics(share.range, share.createdAt);
  return (
    <div className="min-h-svh">
      <header className="border-b bg-card px-6 py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-base font-semibold">FirstGear Driving School</h1>
          <p className="text-sm text-muted-foreground">{m.label} · {share.snapshot ? "Snapshot" : "Read-only"} · Expires {share.expiresAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}.</p>
          <PrintButton label="Print / PDF" />
        </div>
      </header>
      <main className="mx-auto max-w-7xl p-6">
        <ReportView m={m} />
      </main>
    </div>
  );
}
