import { CATEGORY_LABEL, METHOD_LABEL, type Category, type Method } from "@/features/admin/billing/labels";
import type { Metrics } from "./metrics";

const cell = (v: string | number | null) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** One flat "section,item,value" table: opens cleanly in Excel / Sheets. */
export function metricsToCsv(m: Pick<Metrics, "label" | "incomeInr" | "byCategory" | "byMethod" | "perCourse" | "billedInr" | "collectedInr" | "outstandingInr" | "lessonsDelivered" | "vehicles" | "passRate" | "enquiries" | "newLearners">): string {
  const rows: (string | number | null)[][] = [["Section", "Item", "Value"], ["Report", "Period", m.label]];
  rows.push(["Income", "Total collected (INR)", m.incomeInr]);
  for (const [c, v] of Object.entries(m.byCategory)) rows.push(["Income by category (INR)", CATEGORY_LABEL[c as Category], v]);
  for (const [k, v] of Object.entries(m.byMethod)) rows.push(["Income by method (INR)", METHOD_LABEL[k as Method], v]);
  for (const c of m.perCourse) rows.push(["Income per course (INR)", c.name, c.amountInr]);
  rows.push(["Billing", "Billed (INR)", m.billedInr], ["Billing", "Collected (INR)", m.collectedInr], ["Billing", "Outstanding dues (INR)", m.outstandingInr]);
  rows.push(["Lessons", "Delivered", m.lessonsDelivered]);
  for (const v of m.vehicles) {
    rows.push(["Vehicle running cost (INR)", `${v.name} (${v.regNumber}) total`, v.totalInr]);
    rows.push(["Vehicle cost per lesson (INR)", `${v.name} (${v.regNumber})`, v.costPerLessonInr]);
  }
  rows.push(["Licence", "First-try pass rate in period (%)", m.passRate.pct], ["Licence", "Passed first try in period", m.passRate.passedFirstTry], ["Licence", "Took the test in period", m.passRate.tookTest]);
  rows.push(["Enquiries", "Created", m.enquiries.created], ["Enquiries", "Converted", m.enquiries.converted], ["Enquiries", "Conversion (%)", m.enquiries.ratePct]);
  for (const s of m.enquiries.bySource) rows.push(["Enquiries by source", `${s.source} (created)`, s.created], ["Enquiries by source", `${s.source} (converted)`, s.converted]);
  rows.push(["Learners", "New learners", m.newLearners]);
  return rows.map((r) => r.map(cell).join(",")).join("\n") + "\n";
}
