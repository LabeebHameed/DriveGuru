import type { Category } from "@/features/admin/billing/labels";

export type AllocItem = { category: Category; amountInr: number; gstApplicable: boolean };

/**
 * Spread one payment across the invoice's categories pro-rata. Each line's weight includes its GST
 * (GST on a line counts as that line's income); government fees carry none. Rounds to whole rupees
 * and gives the leftover rupees to the heaviest line so the parts always add up to the payment.
 */
export function allocatePayment(paymentInr: number, items: AllocItem[], gstRatePct: number): Partial<Record<Category, number>> {
  const weights = items.map((i) => i.amountInr * (i.gstApplicable ? 1 + gstRatePct / 100 : 1));
  const total = weights.reduce((s, w) => s + w, 0);
  if (total <= 0 || paymentInr === 0) return {};
  const parts = weights.map((w) => Math.floor((paymentInr * w) / total));
  const leftover = paymentInr - parts.reduce((s, p) => s + p, 0);
  const heaviest = weights.indexOf(Math.max(...weights));
  parts[heaviest] = (parts[heaviest] ?? 0) + leftover;
  const out: Partial<Record<Category, number>> = {};
  items.forEach((item, idx) => {
    out[item.category] = (out[item.category] ?? 0) + (parts[idx] ?? 0);
  });
  return out;
}

const REACHED_TEST = new Set(["test_passed", "dl_issued", "test_failed"]);
const PASSED = new Set(["test_passed", "dl_issued"]);

/** First-try pass rate: passed with at most one attempt, over everyone who has taken the test. */
export function firstTryPassRate(cases: { stage: string; attempts: number }[]) {
  const took = cases.filter((c) => REACHED_TEST.has(c.stage));
  const passedFirst = took.filter((c) => PASSED.has(c.stage) && c.attempts <= 1).length;
  return { passedFirstTry: passedFirst, tookTest: took.length, pct: took.length ? Math.round((passedFirst / took.length) * 100) : null };
}
