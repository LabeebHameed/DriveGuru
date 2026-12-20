import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/components/shell/admin-shell";
import { Invoice } from "@/features/admin/billing/invoice";
import { PrintButton } from "@/features/admin/billing/print-button";
import { getInvoiceDetail } from "@/features/admin/billing/queries";
import { formatInr } from "@/lib/format";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "Invoice" };
export const dynamic = "force-dynamic";

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string; invoiceId: string }>; searchParams: Promise<{ ok?: string; back?: string }> }) {
  await requireRole("admin");
  const { id, invoiceId } = await params;
  const { ok, back } = await searchParams;
  const detail = await getInvoiceDetail(invoiceId, id);
  if (!detail || detail.invoice.studentId !== id) notFound();
  const { invoice: inv, student, paidInr, balanceInr } = detail;

  return (
    <AdminShell title={`Invoice ${inv.number}`} actions={<PrintButton />}>
      {/* The admin chrome (sidebar, top bar) stays out of the printout. */}
      <style>{"@media print { aside, header, nav { display: none !important; } main { padding: 0 !important; max-width: none !important; } }"}</style>
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        <Link href={`/admin/students/${id}${back ? "?back=" + encodeURIComponent(back) : ""}#billing`} className="text-xs text-muted-foreground underline-offset-4 hover:underline print:hidden">← Back to {student?.name ?? "student"}</Link>
        {ok ? <p className="rounded-2xl bg-primary/10 px-4 py-2 text-sm print:hidden">{ok}</p> : null}

        <div className="record-summary print:hidden">
          <div>Invoice total<strong>{formatInr(inv.totalInr)}</strong></div>
          <div>Received<strong>{formatInr(paidInr)}</strong></div>
          <div>Balance due<strong className={balanceInr ? "work-warn" : "work-success"}>{formatInr(balanceInr)}</strong></div>
        </div>
        <Invoice detail={detail} />
      </div>
    </AdminShell>
  );
}
