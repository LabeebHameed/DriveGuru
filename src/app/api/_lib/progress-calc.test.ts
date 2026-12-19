import { describe, expect, it } from "vitest";
import { readyForTest, summariseSkills } from "./progress-calc";

const t = (day: number, score: number, total = 20) => ({ score, total, takenAt: new Date(2026, 11, day) });

describe("readyForTest", () => {
  it("needs the last three tests to pass", () => {
    expect(readyForTest([t(1, 18), t(2, 15), t(3, 14)])).toBe(true);
    expect(readyForTest([t(1, 18), t(2, 5), t(3, 14)])).toBe(false);
    expect(readyForTest([t(1, 18), t(2, 15)])).toBe(false);
  });
  it("only looks at the most recent streak", () => {
    expect(readyForTest([t(1, 2), t(2, 15), t(3, 16), t(4, 17)])).toBe(true);
    expect(readyForTest([t(1, 20), t(2, 20), t(3, 20), t(4, 3)])).toBe(false);
  });
});

describe("summariseSkills", () => {
  it("averages each skill and keeps the latest rating", () => {
    const out = summariseSkills([
      { at: new Date(2026, 11, 2), skills: { steering: 4, braking: 2 } },
      { at: new Date(2026, 11, 1), skills: { steering: 2 } },
    ]);
    expect(out.find((s) => s.skill === "steering")).toEqual({ skill: "steering", average: 3, latest: 4, samples: 2 });
    expect(out.find((s) => s.skill === "braking")).toMatchObject({ average: 2, latest: 2 });
  });
});
