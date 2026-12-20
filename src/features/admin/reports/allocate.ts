import { ymd } from "@/server/scheduling/rules";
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

export type PassRateCase = { firstTestOn?: string | null; stage: string; attempts: number; testDate?: string | null; updatedAt?: Date | string | null };

/** YYYY-MM-DD (local time) the learner's test result counts for: the test date, else when the result was recorded. */
export function testTakenOn(c: Pick<PassRateCase, "firstTestOn" | "testDate" | "updatedAt">): string | null {
  if (c.firstTestOn) return c.firstTestOn;
  if (c.testDate) return c.testDate;
  if (!c.updatedAt) return null;
  return ymd(new Date(c.updatedAt));
}

/**
 * First-try pass rate: passed with at most one attempt, over everyone who has taken the test.
 * With `period` ([start, end) as YYYY-MM-DD) only tests taken in that period count; without it, all time.
 * Retain the first attempt across rebooking. Older records fall back to their last known result.
 */
export function firstTryPassRate(cases: PassRateCase[], period?: { start: string; end: string }) {
  const took = cases.filter((c) => {
    if (!c.firstTestOn && !REACHED_TEST.has(c.stage)) return false;
    if (!period) return true;
    const on = testTakenOn(c);
    return on !== null && on >= period.start && on < period.end;
  });
  const passedFirst = took.filter((c) => PASSED.has(c.stage) && c.attempts <= 1).length;
  return { passedFirstTry: passedFirst, tookTest: took.length, pct: took.length ? Math.round((passedFirst / took.length) * 100) : null };
}
