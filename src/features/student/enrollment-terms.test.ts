import { describe, expect, it } from "vitest";
import { enrollmentTerms, type TermsCourse } from "./enrollment-terms";

const course: TermsCourse = {
  courseName: "Car Premium", minutes: 45, lessonCount: 20, priceInr: 12000, extraLessonPriceInr: 450,
  simulatorSessions: 2, includesPickup: true, includesTheory: false, includesLicence: true, govtFeeInr: 1500,
};
const get = (terms: ReturnType<typeof enrollmentTerms>, heading: string) => terms.find(t => t.heading === heading)!.text;

describe("enrollmentTerms", () => {
  it("builds the terms from the course", () => {
    const terms = enrollmentTerms(course);
    expect(get(terms, "Course")).toBe("Car Premium");
    expect(get(terms, "Fee")).toContain("12,000");
    expect(get(terms, "Fee")).toContain("1,500");
    expect(get(terms, "Lessons")).toContain("20 lessons of 45 minutes");
    expect(get(terms, "Lessons")).toContain("2 simulator sessions");
    expect(get(terms, "Lessons")).toContain("450");
    expect(get(terms, "School rules")).toContain("3 hours");
  });

  it("prices pay-per-lesson courses per lesson", () => {
    const terms = enrollmentTerms({ ...course, lessonCount: null, priceInr: 800 });
    expect(get(terms, "Fee")).toContain("per lesson");
    expect(get(terms, "Lessons")).toBe("Each lesson is 45 minutes.");
  });
});
