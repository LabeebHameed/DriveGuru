import Link from "next/link";
import { formatInr, formatYmd } from "@/lib/format";
import { owingList, type InvoiceRow } from "../billing/calc";
import { formatHours } from "../payroll/calc";
import { getPayrollRows } from "../payroll/queries";
import { toYmd } from "./range";

function Ledger({ rows }: { rows: InvoiceRow[] }) {
  if (!rows.length) return <p className="mt-3 text-sm">No invoices to show.</p>;
  return <div className="report-scroll"><table className="ledger">
    <thead><tr><th>Learner</th><th>Invoice</th><th>Due</th><th>Status</th><th>Billed</th><th>Paid</th><th>Balance</th></tr></thead>
    <tbody>{rows.map(r => <tr key={r.id}>
      <td><Link href={`/admin/students/${r.studentId}#billing`}>{r.studentName}</Link></td>
      <td><Link href={`/admin/students/${r.studentId}/invoices/${r.id}`}>{r.number}</Link></td>
      <td>{formatYmd(r.dueOn)}</td><td>{r.status}</td><td>{formatInr(r.totalInr)}</td><td>{formatInr(r.paidInr)}</td>
      <td>{r.status === "void" ? "—" : formatInr(r.balanceInr)}</td>
    </tr>)}</tbody>
  </table></div>;
}

export async function Office({ rows, start, end }: { rows: InvoiceRow[]; start: Date; end: Date }) {
  const from = toYmd(start);
  const to = toYmd(new Date(end.getTime() - 1));
  const pay = await getPayrollRows(from, to);
  const due = owingList(rows);
  const period = rows.filter(r => r.issuedAt >= start && r.issuedAt < end);
  return <div className="financial report-private" id="office">
    <div><h2>Office only</h2><small>Names, invoices and payroll stay out of the owner link and CSV.</small></div>
    <details><summary>Outstanding balances · {due.length} open invoices across all dates</summary><Ledger rows={due} /></details>
    <details><summary>Invoices issued this period · {period.length}</summary><Ledger rows={period} /></details>
    <details><summary>Instructor payroll · {formatInr(pay.reduce((s, r) => s + r.amountInr, 0))} estimated</summary>
      <small>Logged drive time or scheduled duration, including no-shows. Open an instructor to review payouts.</small>
      <div className="report-scroll"><table>
        <thead><tr><th>Instructor</th><th>Payable hours</th><th>Hourly rate</th><th>Estimated pay</th><th>Period payout</th></tr></thead>
        <tbody>{pay.map(r => <tr key={r.id}>
          <td><Link href={`/admin/instructors/${r.id}?from=${from}&to=${to}#pay`}>{r.name}</Link></td>
          <td>{formatHours(r.minutes)}</td><td>{r.missingRate ? "Rate missing" : formatInr(r.rate)}</td>
          <td>{r.missingRate ? "—" : formatInr(r.amountInr)}</td><td>{r.hasPayout ? "Created" : "—"}</td>
        </tr>)}</tbody>
      </table></div>
    </details>
  </div>;
}
