import { describe, expect, it } from "vitest";
import { decideLessonKind } from "./lesson-kind";

const car = { lessonCount: 20, priceInr: 7500, extraLessonPriceInr: 450 };

describe("decideLessonKind", () => {
  it("books course lessons while some are left", () => {
    expect(decideLessonKind(car, 0).kind).toBe("course");
    expect(decideLessonKind(car, 19)).toEqual({ kind: "course", priceInr: null, invoiceCategory: null });
  });
  it("charges extra lessons once the course is used up", () => {
    expect(decideLessonKind(car, 20)).toEqual({ kind: "extra", priceInr: 450, invoiceCategory: "extra_lesson" });
    expect(decideLessonKind(car, 25).kind).toBe("extra");
  });
  it("charges refresher lessons the course price", () => {
    expect(decideLessonKind({ lessonCount: null, priceInr: 700, extraLessonPriceInr: 450 }, 0)).toEqual({
      kind: "refresher",
      priceInr: 700,
      invoiceCategory: "refresher",
    });
  });
});
