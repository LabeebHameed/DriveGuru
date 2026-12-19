import { describe, expect, it } from "vitest";
import { lessonsLeft } from "./lessons-left";

describe("lessonsLeft", () => {
  it("counts down from the course lesson count", () => {
    expect(lessonsLeft(20, 3)).toEqual({ total: 20, done: 3, left: 17 });
  });

  it("never goes below zero", () => {
    expect(lessonsLeft(10, 12).left).toBe(0);
  });

  it("has no left count for pay-per-lesson courses", () => {
    expect(lessonsLeft(null, 2)).toEqual({ total: null, done: 2, left: null });
  });
});
