import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { recordPaymentAction, sendReminderAction } from "@/features/admin/billing/actions"
import { InvoiceForm } from "@/features/admin/billing/invoice-form"
import { METHODS, METHOD_LABEL } from "@/features/admin/billing/labels"
import { Empty, Section, Select, Table } from "@/features/admin/ui"
import { formatDateTime, formatInr } from "@/lib/format"

type Invoice = { id: string; number: string; issuedAt: Date; status: "unpaid" | "partial" | "paid" | "void"; totalInr: number; paidInr: number; balanceInr: number }
type Payment = { id: string; paidAt: Date; amountInr: number; method: string; reference: string | null }

const statusVariant = { unpaid: "destructive", partial: "secondary", paid: "default", void: "outline" } as const

/** A learner's invoices and payments, plus "Record payment" and "New invoice" (ad-hoc lines). */
export function BillingSection({ studentId, invoices, payments }: { studentId: string; invoices: Invoice[]; payments: Payment[] }) {
  const owing = invoices.filter((i) => i.status !== "void" && i.balanceInr > 0)
  return (
    <div id="billing" className="scroll-mt-20">
      <Section title="Invoices and payments">
        {invoices.length ? (
          <Table>
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Issued</th>
                <th>Status</th>
                <th className="text-right">Total</th>
                <th className="text-right">Paid</th>
                <th className="text-right">Balance</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.id}>
                  <td>
                    <Link href={`/admin/students/${studentId}/invoices/${inv.id}`} className="font-medium underline-offset-4 hover:underline">
                      {inv.number}
                    </Link>
                  </td>
                  <td className="text-muted-foreground">{formatDateTime(inv.issuedAt)}</td>
                  <td>
                    <Badge variant={statusVariant[inv.status]}>{inv.status}</Badge>
                  </td>
                  <td className="text-right tabular-nums">{formatInr(inv.totalInr)}</td>
                  <td className="text-right tabular-nums">{formatInr(inv.paidInr)}</td>
                  <td className="text-right tabular-nums">{formatInr(inv.balanceInr)}</td>
                  <td className="text-right">
                    {inv.status !== "void" && inv.balanceInr > 0 ? (
                      <form action={sendReminderAction}>
                        <input type="hidden" name="invoiceId" value={inv.id} />
                        <input type="hidden" name="studentId" value={studentId} />
                        <Button type="submit" size="xs" variant="outline">
                          Send reminder
                        </Button>
                      </form>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <Empty>No invoices.</Empty>
        )}
        {payments.length ? (
          <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
            {payments.map((p) => (
              <li key={p.id}>
                {formatDateTime(p.paidAt)} · {formatInr(p.amountInr)} by {p.method}
                {p.reference ? ` (${p.reference})` : ""}
              </li>
            ))}
          </ul>
        ) : null}

        <details className="rounded-2xl ring-1 ring-foreground/10">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium">Record payment</summary>
          <div className="border-t p-4">
            {owing.length === 0 ? (
              <Empty>No open invoices.</Empty>
            ) : (
              <form action={recordPaymentAction} className="grid gap-3 sm:grid-cols-5">
                <input type="hidden" name="studentId" value={studentId} />
                <label className="flex flex-col gap-1 text-xs text-muted-foreground sm:col-span-2">
                  Invoice
                  <Select name="invoiceId" required defaultValue={owing[0]!.id}>
                    {owing.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.number} · owes {formatInr(r.balanceInr)}
                      </option>
                    ))}
                  </Select>
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                  Amount (INR)
                  <Input name="amountInr" type="number" min={1} required />
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                  Method
                  <Select name="method" defaultValue="cash">
                    {METHODS.map((m) => (
                      <option key={m} value={m}>
                        {METHOD_LABEL[m]}
                      </option>
                    ))}
                  </Select>
                </label>
                <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                  Reference
                  <Input name="reference" placeholder="UPI ref / receipt no." />
                </label>
                <div className="sm:col-span-5">
                  <Button type="submit" size="sm">
                    Record payment
                  </Button>
                </div>
              </form>
            )}
          </div>
        </details>

        <details className="rounded-2xl ring-1 ring-foreground/10">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium">New invoice</summary>
          <div className="border-t p-4">
            <InvoiceForm studentId={studentId} />
          </div>
        </details>
      </Section>
    </div>
  )
}
