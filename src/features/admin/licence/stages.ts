import { daysBetween } from "@/server/licence/dates";

/** Licence pipeline stage and alert logic (pure). Dates are YYYY-MM-DD. */

export const STAGES = ["docs_pending", "docs_collected", "ll_applied", "ll_issued", "test_booked", "test_failed", "test_passed", "dl_issued"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABEL: Record<Stage, string> = {
  docs_pending: "Docs pending",
  docs_collected: "Docs collected",
  ll_applied: "LL applied",
  ll_issued: "LL issued",
  test_booked: "Test booked",
  test_failed: "Test failed",
  test_passed: "Test passed",
  dl_issued: "DL issued",
};

export const REQUIRED_DOCS = ["id_proof", "address_proof", "photo"] as const;
export const EXPIRY_ALERT_DAYS = 30;
export const TEST_SOON_DAYS = 7;

export function docsComplete(types: Iterable<string>): boolean {
  const have = new Set(types);
  return REQUIRED_DOCS.every((d) => have.has(d));
}

export function missingDocs(types: Iterable<string>): string[] {
  const have = new Set(types);
  return REQUIRED_DOCS.filter((d) => !have.has(d));
}

/** Stored stage, but "docs pending" shows as collected once all three documents are on file. */
export function effectiveStage(stage: Stage | null | undefined, hasAllDocs: boolean): Stage {
  const s = stage ?? "docs_pending";
  return s === "docs_pending" && hasAllDocs ? "docs_collected" : s;
}

/** Why a test date is not allowed, or null when it is fine. */
export function validateTestDate(testDate: string, c: { testEligibleFrom: string | null; llExpiresOn: string | null }): string | null {
  if (!c.testEligibleFrom || !c.llExpiresOn) return "Record the learner's licence issue date first; the test window comes from it.";
  if (testDate < c.testEligibleFrom) return `Too early: the RTO test is allowed only 30 days after the LL, from ${c.testEligibleFrom}.`;
  if (testDate > c.llExpiresOn) return `Too late: the learner's licence expires on ${c.llExpiresOn}.`;
  return null;
}

/** Offer shown after a pass: Car Learner after Two-Wheeler, Refresher otherwise. */
export function nextCourseOffer(courseName: string | null | undefined): string {
  return /two|bike|scooter/i.test(courseName ?? "") ? "Car Learner" : "Refresher";
}

export type LicenceRow = {
  studentId: string;
  name: string;
  stage: Stage;
  llExpiresOn: string | null;
  testEligibleFrom: string | null;
  testDate: string | null;
};

const DONE: Stage[] = ["test_passed", "dl_issued"];

export function licenceAlerts(rows: LicenceRow[], today: string) {
  const expiring = rows
    .filter((r) => r.llExpiresOn && !DONE.includes(r.stage) && daysBetween(today, r.llExpiresOn) <= EXPIRY_ALERT_DAYS)
    .map((r) => ({ ...r, days: daysBetween(today, r.llExpiresOn!) }))
    .sort((a, b) => a.days - b.days);
  const eligible = rows.filter(
    (r) =>
      (r.stage === "ll_issued" || r.stage === "test_failed") &&
      r.testEligibleFrom &&
      r.testEligibleFrom <= today &&
      !(r.llExpiresOn && r.llExpiresOn < today),
  );
  const testsSoon = rows
    .filter((r) => r.stage === "test_booked" && r.testDate && daysBetween(today, r.testDate) >= 0 && daysBetween(today, r.testDate) <= TEST_SOON_DAYS)
    .sort((a, b) => a.testDate!.localeCompare(b.testDate!));
  return { expiring, eligible, testsSoon };
}

export function stageCounts(stages: Stage[]): Record<Stage, number> {
  const out = Object.fromEntries(STAGES.map((s) => [s, 0])) as Record<Stage, number>;
  for (const s of stages) out[s] += 1;
  return out;
}
