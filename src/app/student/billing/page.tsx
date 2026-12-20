import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/server/auth/session";
import { invoiceTotals } from "@/features/admin/billing/calc";
import { getInvoiceDetail, listInvoices } from "@/features/admin/billing/queries";
import { Invoice } from "@/features/admin/billing/invoice";
import { PrintButton } from "@/features/admin/billing/print-button";
import { formatDate, formatInr } from "@/lib/format";
import { z } from "zod";

export const metadata = { title: "Invoices & payments" };

export default async function Billing({ searchParams }: PageProps<"/student/billing">) {
  const { sub } = await requireRole("student");
  const { invoice } = await searchParams;
  if (invoice !== undefined) {
    const id = z.uuid().safeParse(invoice);
    if (!id.success) notFound();
    const detail = await getInvoiceDetail(id.data, sub);
    if (!detail || detail.invoice.status === "void") notFound();
    return <div className="grid min-w-0 gap-4">
      <style>{"@media print { header, nav, .route-heading { display:none!important } }"}</style>
      <div className="flex items-center justify-between print:hidden">
        <Link href="/student/billing">← All invoices</Link><PrintButton />
      </div>
      <Invoice detail={detail} />
    </div>;
  }
  const rows = (await listInvoices(sub)).filter(r => r.status !== "void");
  const totals = invoiceTotals(rows);
  return <div className="grid gap-3">
    <section className="panel grid gap-1 p-4">
      <p className="text-sm">Balance due</p>
      <strong className="text-3xl">{formatInr(totals.outstandingInr)}</strong>
      <p className="text-sm">{formatInr(totals.collectedInr)} paid of {formatInr(totals.billedInr)}</p>
    </section>
    {rows.map(r => <Link className="panel grid gap-1 p-4" key={r.id} href={`/student/billing?invoice=${r.id}`}>
      <div className="flex justify-between"><strong>{r.number}</strong><span>{formatInr(r.totalInr)} ↗</span></div>
      <p className="text-sm text-muted-foreground">{formatDate(r.issuedAt)} · {r.balanceInr ? formatInr(r.balanceInr) + " due" : "Paid in full"}</p>
    </Link>)}
    {!rows.length && <p>No invoices yet.</p>}
  </div>;
}
