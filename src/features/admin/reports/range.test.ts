import { describe, expect, it } from "vitest";
import { parseRange, rangeBounds, toYmd } from "./range";

describe("rangeBounds", () => {
  // Saturday 19 Dec 2026
  const now = new Date(2026, 11, 19, 15, 30);
  it("today", () => {
    const { start, end } = rangeBounds("today", now);
    expect(toYmd(start)).toBe("2026-12-19");
    expect(toYmd(end)).toBe("2026-12-20");
  });
  it("week starts on Monday", () => {
    const { start, end } = rangeBounds("week", now);
    expect(toYmd(start)).toBe("2026-12-14");
    expect(toYmd(end)).toBe("2026-12-21");
  });
  it("week on a Sunday still starts the previous Monday", () => {
    expect(toYmd(rangeBounds("week", new Date(2026, 11, 20)).start)).toBe("2026-12-14");
  });
  it("month", () => {
    const { start, end } = rangeBounds("month", now);
    expect(toYmd(start)).toBe("2026-12-01");
    expect(toYmd(end)).toBe("2027-01-01");
  });
  it("parses unknown ranges to the fallback", () => {
    expect(parseRange("year")).toBe("week");
    expect(parseRange("month")).toBe("month");
  });
});

it("keeps the school month at the UTC boundary and can share the closed month", () => {
  const now = new Date("2026-12-31T18:30Z");
  expect(rangeBounds("month", now).start).toEqual(now);
  expect(rangeBounds("previous", now)).toEqual({ start: new Date("2026-11-30T18:30Z"), end: now });
});
