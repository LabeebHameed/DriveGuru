import { describe, expect, it } from "vitest";
import { isYmd, minutesTaught, monthPeriod, payoutAmount } from "./calc";

describe("payroll calc", () => {
  it("counts completed and no-show lessons only", () => {
    expect(
      minutesTaught([
        { status: "completed", durationMinutes: 60 },
        { status: "no_show", durationMinutes: 45 },
        { status: "cancelled", durationMinutes: 60 },
        { status: "scheduled", durationMinutes: 60 },
      ]),
    ).toBe(105);
  });
  it("pays by the hour, rounded to rupees", () => {
    expect(payoutAmount(105, 300)).toBe(525);
    expect(payoutAmount(50, 250)).toBe(208);
    expect(payoutAmount(0, 300)).toBe(0);
  });
  it("defaults to the current month", () => {
    expect(monthPeriod(new Date(2026, 1, 10))).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });
  it("validates dates", () => {
    expect(isYmd("2026-12-01")).toBe(true);
    expect(isYmd("12/01/2026")).toBe(false);
  });
});
