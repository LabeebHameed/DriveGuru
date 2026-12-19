import { describe, expect, it } from "vitest";
import { hoursFromMinutes, leaveRange, monthBounds, weekBounds } from "./logic";

describe("weekBounds", () => {
  it("runs Monday to Monday", () => {
    // Sat 19 Dec 2026
    const { start, end } = weekBounds(new Date(2026, 11, 19, 15, 0));
    expect([start.getFullYear(), start.getMonth(), start.getDate()]).toEqual([2026, 11, 14]);
    expect([end.getMonth(), end.getDate()]).toEqual([11, 21]);
  });
  it("treats Sunday as the end of the week", () => {
    const { start } = weekBounds(new Date(2026, 11, 20));
    expect(start.getDate()).toBe(14);
  });
});

describe("monthBounds", () => {
  it("covers the calendar month", () => {
    const { start, end } = monthBounds(new Date(2026, 11, 19));
    expect([start.getMonth(), start.getDate(), end.getFullYear(), end.getMonth(), end.getDate()]).toEqual([11, 1, 2027, 0, 1]);
  });
});

describe("leaveRange", () => {
  it("includes the last day", () => {
    const { start, end } = leaveRange("2026-12-21", "2026-12-22");
    expect(end.getTime() - start.getTime()).toBe(2 * 86_400_000);
  });
});

describe("hoursFromMinutes", () => {
  it("rounds to a tenth", () => expect(hoursFromMinutes(450)).toBe(7.5));
});
