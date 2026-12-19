import { describe, expect, it } from "vitest";
import { isLateCancel, istAt, overlaps, startOfIstDay, withinSchoolHours, withinShift, ymd } from "./rules";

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

// The school is in IST (UTC+05:30): these dates are given in UTC and must be judged by the IST clock, whatever the server zone.
const utc = (iso: string) => new Date(`${iso}Z`);

describe("scheduling rules run on IST, not the server's zone", () => {
  it("6 AM IST is 00:30 UTC; 8 PM IST is 14:30 UTC", () => {
    expect(withinSchoolHours(utc("2026-12-21T00:30:00"), 45)).toBe(true);
    expect(withinSchoolHours(utc("2026-12-21T00:00:00"), 45)).toBe(false); // 5:30 IST
    expect(withinSchoolHours(utc("2026-12-21T13:45:00"), 45)).toBe(true); // 19:15-20:00 IST
    expect(withinSchoolHours(utc("2026-12-21T14:00:00"), 45)).toBe(false); // ends 20:15 IST
  });
  it("a mid-day UTC time that is outside IST hours is refused", () => {
    expect(withinSchoolHours(utc("2026-12-21T15:00:00"), 45)).toBe(false); // 20:30 IST
    expect(withinSchoolHours(utc("2026-12-21T20:00:00"), 45)).toBe(false); // 01:30 IST next day
  });
  it("shifts use the IST hour", () => {
    expect(withinShift("morning", utc("2026-12-21T06:45:00"), 45)).toBe(true); // 12:15-13:00 IST
    expect(withinShift("morning", utc("2026-12-21T07:00:00"), 45)).toBe(false); // 12:30 IST
    expect(withinShift("evening", utc("2026-12-21T07:30:00"), 30)).toBe(true); // 13:00 IST
    expect(withinShift("evening", utc("2026-12-21T07:00:00"), 30)).toBe(false); // 12:30 IST
  });
  it("the calendar day is the IST day", () => {
    expect(ymd(utc("2026-12-21T19:00:00"))).toBe("2026-12-22"); // 00:30 IST
    expect(ymd(utc("2026-12-21T18:29:00"))).toBe("2026-12-21");
    expect(startOfIstDay(utc("2026-12-21T19:00:00")).toISOString()).toBe("2026-12-21T18:30:00.000Z");
    expect(istAt(utc("2026-12-21T05:00:00"), 6, 0).toISOString()).toBe("2026-12-21T00:30:00.000Z");
  });
});
