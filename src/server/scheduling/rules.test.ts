import { describe, expect, it } from "vitest";
import { isLateCancel, overlaps, withinSchoolHours, withinShift } from "./rules";

const at = (h: number, m = 0) => new Date(2026, 11, 21, h, m);

describe("scheduling rules", () => {
  it("detects overlap but not back-to-back", () => {
    expect(overlaps(at(7), 45, at(7, 30), 45)).toBe(true);
    expect(overlaps(at(7), 45, at(7, 45), 45)).toBe(false);
  });
  it("enforces 6 AM to 8 PM", () => {
    expect(withinSchoolHours(at(6), 45)).toBe(true);
    expect(withinSchoolHours(at(5, 30), 30)).toBe(false);
    expect(withinSchoolHours(at(19, 30), 45)).toBe(false);
  });
  it("enforces shifts", () => {
    expect(withinShift("morning", at(12, 15), 45)).toBe(true);
    expect(withinShift("morning", at(12, 30), 45)).toBe(false);
    expect(withinShift("evening", at(13), 30)).toBe(true);
  });
  it("counts cancellations under 3 hours", () => {
    expect(isLateCancel(at(10), at(8))).toBe(true);
    expect(isLateCancel(at(10), at(6, 59))).toBe(false);
  });
});
