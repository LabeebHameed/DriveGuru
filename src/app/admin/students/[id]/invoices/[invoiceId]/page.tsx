import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/components/shell/admin-shell";
import { Badge } from "@/components/ui/badge";
import { splitGst } from "@/features/admin/billing/calc";
import { CATEGORY_LABEL, METHOD_LABEL, SCHOOL } from "@/features/admin/billing/labels";
import { PrintButton } from "@/features/admin/billing/print-button";
import { getInvoiceDetail } from "@/features/admin/billing/queries";
import { formatDate, formatInr, formatYmd } from "@/lib/format";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "Invoice" };
export const dynamic = "force-dynamic";

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string; invoiceId: string }>; searchParams: Promise<{ ok?: string; back?: string }> }) {
  await requireRole("admin");
  const { id, invoiceId } = await params;
  const { ok, back } = await searchParams;
  const detail = await getInvoiceDetail(invoiceId);
  if (!detail || detail.invoice.studentId !== id) notFound();
  const { invoice: inv, student, items, payments, paidInr, balanceInr } = detail;

  const schoolItems = items.filter((i) => i.gstApplicable);
  const govtItems = items.filter((i) => !i.gstApplicable);
  const { cgstInr, sgstInr } = splitGst(inv.gstInr);
  const halfRate = inv.gstRatePct / 2;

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
        <div className="flex flex-col gap-6 rounded-2xl admin-invoice bg-card p-4 sm:p-8 ring-1 ring-foreground/10 print:rounded-none print:p-0 print:ring-0">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-lg font-semibold">{SCHOOL.name}</div>
              <div className="text-sm text-muted-foreground">{SCHOOL.city}</div>
              <div className="text-sm text-muted-foreground">GSTIN: {SCHOOL.gstin}</div>
            </div>
            <div className="text-right text-sm">
              <div className="text-base font-semibold">TAX INVOICE</div>
              <div>No. {inv.number}</div>
              <div className="text-muted-foreground">Issued {formatDate(inv.issuedAt)}</div>
              {inv.dueOn ? <div className="text-muted-foreground">Due {formatYmd(inv.dueOn)}</div> : null}
              <Badge variant={inv.status === "paid" ? "default" : "secondary"} className="mt-1 print:hidden">{inv.status}</Badge>
            </div>
          </div>

          <div className="text-sm">
            <div className="text-xs uppercase text-muted-foreground">Billed to</div>
            <div className="font-medium">{student?.name ?? "Learner"}</div>
            {student?.address ? <div>{student.address}</div> : null}
            {student?.phone ? <div>{student.phone}</div> : null}
            {student?.email ? <div>{student.email}</div> : null}
          </div>

          <table className="w-full text-sm [&_td]:py-1.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-medium [&_th]:text-muted-foreground [&_tr]:border-b">
            <thead>
              <tr><th>School fees</th><th className="text-right">Qty</th><th className="text-right">Rate</th><th className="text-right">Amount</th></tr>
            </thead>
            <tbody>
              {schoolItems.map((i) => (
                <tr key={i.id}>
                  <td>{i.description}<span className="block text-xs text-muted-foreground">{CATEGORY_LABEL[i.category]}</span></td>
                  <td className="text-right tabular-nums">{i.quantity}</td>
                  <td className="text-right tabular-nums">{formatInr(i.unitPriceInr)}</td>
                  <td className="text-right tabular-nums">{formatInr(i.amountInr)}</td>
                </tr>
              ))}
              <tr><td colSpan={3} className="text-right">Subtotal</td><td className="text-right tabular-nums">{formatInr(inv.subtotalInr)}</td></tr>
              <tr><td colSpan={3} className="text-right text-muted-foreground">CGST @ {halfRate}%</td><td className="text-right tabular-nums">{formatInr(cgstInr)}</td></tr>
              <tr><td colSpan={3} className="text-right text-muted-foreground">SGST @ {halfRate}%</td><td className="text-right tabular-nums">{formatInr(sgstInr)}</td></tr>
              <tr className="font-medium"><td colSpan={3} className="text-right">School fees incl. GST</td><td className="text-right tabular-nums">{formatInr(inv.subtotalInr + inv.gstInr)}</td></tr>
            </tbody>
          </table>

          {govtItems.length > 0 ? (
            <table className="w-full text-sm [&_td]:py-1.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-medium [&_th]:text-muted-foreground [&_tr]:border-b">
              <thead>
                <tr><th>Government (RTO) fees, collected on your behalf, no GST</th><th className="text-right">Amount</th></tr>
              </thead>
              <tbody>
                {govtItems.map((i) => (
                  <tr key={i.id}><td>{i.description}</td><td className="text-right tabular-nums">{formatInr(i.amountInr)}</td></tr>
                ))}
                <tr className="font-medium"><td className="text-right">Government fees</td><td className="text-right tabular-nums">{formatInr(inv.govtFeeInr)}</td></tr>
              </tbody>
            </table>
          ) : null}

          <div className="ml-auto flex w-full max-w-xs flex-col gap-1 text-sm">
            <div className="flex justify-between border-t pt-2 text-base font-semibold"><span>Grand total</span><span className="tabular-nums">{formatInr(inv.totalInr)}</span></div>
            <div className="flex justify-between text-muted-foreground"><span>Payments received</span><span className="tabular-nums">{formatInr(paidInr)}</span></div>
            <div className="flex justify-between font-medium"><span>Balance due</span><span className="tabular-nums">{formatInr(balanceInr)}</span></div>
          </div>

          {payments.length > 0 ? (
            <div className="text-xs text-muted-foreground">
              <div className="mb-1 font-medium uppercase">Payments</div>
              {payments.map((p) => (
                <div key={p.id} className="flex justify-between">
                  <span>{formatDate(p.paidAt)} · {METHOD_LABEL[p.method]}{p.reference ? ` · ${p.reference}` : ""}</span>
                  <span className="tabular-nums">{formatInr(p.amountInr)}</span>
                </div>
              ))}
            </div>
          ) : null}

          <p className="border-t pt-3 text-center text-xs text-muted-foreground">Thank you for learning with {SCHOOL.name}. Drive safe.</p>
        </div>
      </div>
    </AdminShell>
  );
}
