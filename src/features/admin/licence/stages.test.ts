import { describe, expect, it } from "vitest";
import { docsComplete, effectiveStage, licenceAlerts, nextCourseOffer, stageCounts, validateTestDate, type LicenceRow } from "./stages";

const row = (o: Partial<LicenceRow>): LicenceRow => ({ studentId: "s", name: "A", stage: "ll_issued", llExpiresOn: null, testEligibleFrom: null, testDate: null, ...o });

describe("licence stages", () => {
  it("derives docs collected from the three required documents", () => {
    expect(docsComplete(["id_proof", "address_proof", "photo", "other"])).toBe(true);
    expect(docsComplete(["id_proof", "photo"])).toBe(false);
    expect(effectiveStage("docs_pending", true)).toBe("docs_collected");
    expect(effectiveStage("ll_issued", false)).toBe("ll_issued");
    expect(effectiveStage(null, false)).toBe("docs_pending");
  });
  it("refuses test dates outside the LL window", () => {
    const c = { testEligibleFrom: "2026-12-31", llExpiresOn: "2027-06-01" };
    expect(validateTestDate("2026-12-30", c)).toMatch(/Too early/);
    expect(validateTestDate("2027-06-02", c)).toMatch(/Too late/);
    expect(validateTestDate("2027-01-15", c)).toBeNull();
    expect(validateTestDate("2027-01-15", { testEligibleFrom: null, llExpiresOn: null })).toMatch(/issue date/);
  });
  it("offers the next course", () => {
    expect(nextCourseOffer("Two-Wheeler Learner")).toBe("Car Learner");
    expect(nextCourseOffer("Car Learner")).toBe("Refresher");
  });
  it("builds alerts and counts", () => {
    const rows = [
      row({ studentId: "1", llExpiresOn: "2026-12-25" }),
      row({ studentId: "2", llExpiresOn: "2026-12-01" }),
      row({ studentId: "3", stage: "test_passed", llExpiresOn: "2026-12-20" }),
      row({ studentId: "4", testEligibleFrom: "2026-12-10", llExpiresOn: "2027-05-01" }),
      row({ studentId: "5", stage: "test_booked", testDate: "2026-12-22" }),
      row({ studentId: "6", stage: "test_booked", testDate: "2027-01-22" }),
    ];
    const a = licenceAlerts(rows, "2026-12-19");
    expect(a.expiring.map((r) => r.studentId)).toEqual(["2", "1"]);
    expect(a.eligible.map((r) => r.studentId)).toEqual(["4"]);
    expect(a.testsSoon.map((r) => r.studentId)).toEqual(["5"]);
    expect(stageCounts(rows.map((r) => r.stage)).test_booked).toBe(2);
  });
});
