import { formatInr } from "@/lib/format";
import { CATEGORIES, CATEGORY_LABEL, METHODS, METHOD_LABEL } from "../billing/labels";
import { SOURCE_LABELS, type LeadSource } from "../enquiries/logic";
import type { OwnerReport } from "./metrics";
import { Trend } from "./trend";
import "./report.css";

const percent = (n: number | null) => n === null ? "—" : n + "%";

function Receipts({ title, rows, total }: { title: string; rows: [string, number][]; total: number }) {
  return <section>
    <h2>{title}</h2>
    {rows.length === 0 && <small>No receipts in this period.</small>}
    {rows.map(([name, amount]) => <div key={name} className="report-line">
      <div><span>{name}</span><strong>{formatInr(amount)}</strong></div>
      <div className="report-track"><i style={{ width: total ? amount * 100 / total + "%" : 0 }} /></div>
    </div>)}
  </section>;
}

export function ReportView({ m }: { m: OwnerReport }) {
  const e = m.enquiries;
  const fleetCost = m.vehicles.reduce((a, v) => a + v.totalInr, 0);
  return (
    <div className="financial">
      <dl>
        <div><dt>Collected</dt><dd>{formatInr(m.incomeInr)}</dd><small>{formatInr(m.schoolFeesInr)} before GST &amp; RTO</small></div>
        <div><dt>Billed</dt><dd>{formatInr(m.billedInr)}</dd><small>{m.lessonsDelivered} lessons delivered</small></div>
        <div><dt>Outstanding</dt><dd>{formatInr(m.outstandingInr)}</dd><small>Current balance · all dates</small></div>
        <div><dt>First-try pass rate</dt><dd>{percent(m.passRate.pct)}</dd><small>{m.passRate.passedFirstTry} of {m.passRate.tookTest} first attempts</small></div>
        <div><dt>Enquiry conversion</dt><dd>{percent(e.ratePct)}</dd><small>{e.converted} of {e.created} enquiries</small></div>
      </dl>
      <Trend key={m.range} points={m.trend} />
      <div className="report-split">
        <Receipts title="Collections by course" total={m.incomeInr} rows={m.perCourse.map(c => [c.name, c.amountInr])} />
        <Receipts title="Fee breakdown" total={m.incomeInr} rows={CATEGORIES.map(c => [CATEGORY_LABEL[c], m.byCategory[c]])} />
        <Receipts title="Payment methods" total={m.incomeInr} rows={METHODS.map(k => [METHOD_LABEL[k], m.byMethod[k]])} />
      </div>
      <p className="report-caption">Collections include {formatInr(m.gstInr)} in GST and {formatInr(m.byCategory.govt_fee)} in government fees. Partial payments are split proportionally across invoice lines.</p>
      <section>
        <h2>Enquiries by source</h2>
        <small>{m.newLearners} new learners in total. Conversion tracks enquiries opened in {m.label} that have since enrolled.</small>
        {e.created ? <div className="report-scroll"><table>
          <thead><tr><th>Source</th><th>Enquiries</th><th>Enrolled</th><th>Conversion</th></tr></thead>
          <tbody>{e.bySource.map(s => <tr key={s.source}>
            <td>{SOURCE_LABELS[s.source as LeadSource] ?? s.source}</td>
            <td>{s.created}</td><td>{s.converted}</td><td>{percent(Math.round(s.converted * 100 / s.created))}</td>
          </tr>)}</tbody>
        </table></div> : <p>No new enquiries in this period.</p>}
      </section>
      <section>
        <h2>Fleet running costs · {formatInr(fleetCost)}</h2>
        <small>Highest cost first. Approved instructor receipts are counted separately from office logs. Each expense should be entered once.</small>
        <div className="report-scroll"><table>
          <thead><tr>{["Vehicle", "Breakdowns", "Fuel", "Service", "Repairs", "Receipts", "Total", "Lessons", "Per lesson"].map(h => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{m.vehicles.map(v => <tr key={v.id}>
            <td>{v.name}<small className="block">{v.regNumber}</small></td>
            <td>{v.breakdownCount}</td><td>{formatInr(v.fuelInr)}</td><td>{formatInr(v.serviceInr)}</td>
            <td>{formatInr(v.repairInr)}</td><td>{formatInr(v.approvedInr)}</td><td><strong>{formatInr(v.totalInr)}</strong></td>
            <td>{v.lessons}</td><td>{v.costPerLessonInr == null ? "—" : formatInr(v.costPerLessonInr)}</td>
          </tr>)}</tbody>
        </table></div>
      </section>
    </div>
  );
}
