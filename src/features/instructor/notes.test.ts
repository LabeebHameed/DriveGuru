import { describe, expect, it } from "vitest";
import { buildSkills, matchesLearner, needsWorkText, notesInput, weakestSkills } from "./notes";

const s = (skill: string, average: number) => ({ skill, average, latest: average, samples: 2 });

describe("weakestSkills", () => {
  it("lists skills under 3.5, worst first, capped", () => {
    const list = [s("steering", 4.5), s("hill_start", 2), s("reverse_parking", 1.5), s("braking", 3), s("highway", 3.2)];
    expect(weakestSkills(list, 3)).toEqual(["Reverse parking", "Hill start", "Braking"]);
  });
  it("formats the needs-work line", () => {
    expect(needsWorkText([s("reverse_parking", 2), s("hill_start", 2.5)])).toBe("Needs work: reverse parking, hill start");
    expect(needsWorkText([s("steering", 4)])).toBe("No weak skills so far");
    expect(needsWorkText([])).toBe("No skill ratings yet");
  });
});

describe("buildSkills", () => {
  it("keeps practised skills only and defaults to 3", () => {
    expect(buildSkills(["steering", "braking"], { steering: 5, highway: 1 })).toEqual({ steering: 5, braking: 3 });
  });
});

describe("notesInput", () => {
  it("accepts valid notes and rejects bad ratings or skills", () => {
    expect(notesInput.safeParse({ skills: { steering: 4 }, overall: 3, remarks: " ok " }).success).toBe(true);
    expect(notesInput.safeParse({ skills: { steering: 6 }, overall: 3 }).success).toBe(false);
    expect(notesInput.safeParse({ skills: { flying: 3 }, overall: 3 }).success).toBe(false);
    expect(notesInput.safeParse({ skills: {}, overall: 0 }).success).toBe(false);
  });
});

describe("matchesLearner", () => {
  it("matches name case-insensitively", () => expect(matchesLearner("PRI", "Priya Shah", null)).toBe(true));
  it("matches phone ignoring formatting and +91", () => {
    expect(matchesLearner("98765 432", "A", "+91 98765 43210")).toBe(true);
    expect(matchesLearner("+919876543210", "A", "9876543210")).toBe(true);
    expect(matchesLearner("111", "A", "9876543210")).toBe(false);
  });
  it("matches everything for an empty query", () => expect(matchesLearner("  ", "A", null)).toBe(true));
});
