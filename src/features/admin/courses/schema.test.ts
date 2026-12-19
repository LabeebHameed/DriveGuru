import { describe, expect, it } from "vitest";
import { courseSchema } from "./schema";

const base = {
  id: "3f2b8c1e-6d5a-4c3b-9e1f-0a1b2c3d4e5f",
  name: "Car + Licence",
  priceInr: "10500",
  lessonCount: "20",
  lessonMinutes: "45",
  extraLessonPriceInr: "450",
  govtFeeInr: "1000",
  simulatorSessions: "2",
};

describe("courseSchema", () => {
  it("parses form strings and checkboxes", () => {
    const r = courseSchema.parse({ ...base, includesLicence: "on", active: "on" });
    expect(r).toMatchObject({ priceInr: 10500, lessonCount: 20, includesLicence: true, includesPickup: false, active: true });
  });
  it("treats a blank lesson count as pay-per-lesson", () => {
    expect(courseSchema.parse({ ...base, lessonCount: undefined }).lessonCount).toBeUndefined();
  });
  it("rejects a missing price", () => {
    expect(courseSchema.safeParse({ ...base, priceInr: undefined }).success).toBe(false);
  });
});
