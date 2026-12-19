/** Learner's licence rules (pure). Dates are YYYY-MM-DD strings. */

export const TEST_WAIT_DAYS = 30;
export const LL_VALID_MONTHS = 6;

const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y!, m! - 1, d!);
};
const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function addDays(date: string, days: number): string {
  const d = parse(date);
  d.setDate(d.getDate() + days);
  return fmt(d);
}

export function addMonths(date: string, months: number): string {
  const d = parse(date);
  d.setMonth(d.getMonth() + months);
  return fmt(d);
}

/** Given the LL issue date: earliest RTO test date (+30 days) and expiry (+6 months). */
export function learnerLicenceDates(llIssuedOn: string) {
  return { testEligibleFrom: addDays(llIssuedOn, TEST_WAIT_DAYS), llExpiresOn: addMonths(llIssuedOn, LL_VALID_MONTHS) };
}

/** Whole days from `from` to `to` (negative if past). */
export function daysBetween(from: string, to: string): number {
  return Math.round((parse(to).getTime() - parse(from).getTime()) / 86_400_000);
}
