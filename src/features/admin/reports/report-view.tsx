import { formatInr } from "@/lib/format";
import type { Metrics } from "./metrics";
import { Trend } from "./trend";
import "./report.css";

export function ReportView({ m }: { m: Metrics }) {
  return (
    <div className="financial">
      <dl>
        <div><dt>Collected</dt><dd>{formatInr(m.incomeInr)}</dd></div>
        <div><dt>Billed</dt><dd>{formatInr(m.billedInr)}</dd></div>
        <div><dt>Outstanding</dt><dd>{formatInr(m.outstandingInr)}</dd><small>Current unpaid balance</small></div>
        <div><dt>Lessons delivered</dt><dd>{m.lessonsDelivered}</dd></div>
        <div><dt>First-try pass rate</dt><dd>{m.passRate.pct == null ? "n/a" : `${m.passRate.pct}%`}</dd><small>{m.passRate.passedFirstTry} of {m.passRate.tookTest} who took the test · {m.label}</small></div>
      </dl>
      <Trend key={m.range} points={m.trend} />
    </div>
  );
}
