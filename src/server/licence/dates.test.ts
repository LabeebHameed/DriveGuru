import { describe, expect, it } from "vitest";
import { daysBetween, learnerLicenceDates } from "./dates";

describe("learner licence dates", () => {
  it("allows the test after 30 days and expires after 6 months", () => {
    expect(learnerLicenceDates("2026-12-01")).toEqual({ testEligibleFrom: "2026-12-31", llExpiresOn: "2027-06-01" });
  });
  it("counts days", () => {
    expect(daysBetween("2026-12-01", "2026-12-08")).toBe(7);
  });
});
