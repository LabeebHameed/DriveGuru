import { describe, expect, it } from "vitest";
import { isYmd, minutesTaught, paidMinutes, monthPeriod, payoutAmount } from "./calc";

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
  it("pays the minutes logged at the wheel where there are any, else the booked minutes", () => {
    const at = (h: number, m: number) => new Date(2026, 11, 21, h, m);
    expect(
      minutesTaught([
        { status: "completed", durationMinutes: 45, driveStartedAt: at(8, 0), driveEndedAt: at(8, 41) }, // short turn: 41
        { status: "completed", durationMinutes: 45, driveStartedAt: at(9, 0), driveEndedAt: at(9, 47) }, // long turn: 47
        { status: "completed", durationMinutes: 45 }, // nothing logged: booked 45
        { status: "completed", durationMinutes: 45, driveStartedAt: at(10, 0), driveEndedAt: null }, // turn not ended: booked 45
        { status: "cancelled", durationMinutes: 45, driveStartedAt: at(11, 0), driveEndedAt: at(11, 45) },
      ]),
    ).toBe(41 + 47 + 45 + 45);
    expect(paidMinutes({ status: "no_show", durationMinutes: 30 })).toBe(30);
  });
  it("pays by the hour, rounded to rupees", () => {
    expect(payoutAmount(105, 300)).toBe(525);
    expect(payoutAmount(50, 250)).toBe(208);
    expect(payoutAmount(0, 300)).toBe(0);
  });
  it("defaults to the current month", () => {
    expect(monthPeriod(new Date(2026, 1, 10))).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });
  it("uses the school month at the UTC year boundary", () => {
    expect(monthPeriod(new Date("2026-12-31T18:30:00Z"))).toEqual({ from: "2027-01-01", to: "2027-01-31" });
  });
  it("validates dates", () => {
    expect(isYmd("2026-12-01")).toBe(true);
    expect(isYmd("12/01/2026")).toBe(false);
  });
});
