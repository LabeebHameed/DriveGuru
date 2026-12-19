/** Invoice maths (pure). GST applies to the school's own fee only; government fees pass through. */

export const GST_RATE_PCT = 18;

export type Line = { description: string; category: "course_fee" | "extra_lesson" | "licence_service" | "refresher" | "govt_fee"; quantity: number; unitPriceInr: number };

export function computeInvoice(lines: Line[], gstRatePct = GST_RATE_PCT) {
  const items = lines.map((l) => ({ ...l, amountInr: l.quantity * l.unitPriceInr, gstApplicable: l.category !== "govt_fee" }));
  const subtotalInr = items.filter((i) => i.gstApplicable).reduce((s, i) => s + i.amountInr, 0);
  const govtFeeInr = items.filter((i) => !i.gstApplicable).reduce((s, i) => s + i.amountInr, 0);
  const gstInr = Math.round((subtotalInr * gstRatePct) / 100);
  return { items, subtotalInr, gstRatePct, gstInr, govtFeeInr, totalInr: subtotalInr + gstInr + govtFeeInr };
}

export function invoiceStatus(totalInr: number, paidInr: number): "unpaid" | "partial" | "paid" {
  if (paidInr <= 0) return "unpaid";
  return paidInr >= totalInr ? "paid" : "partial";
}
