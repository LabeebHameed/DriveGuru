import { describe, expect, it } from "vitest";
import type { Conflict } from "./conflicts";
import { blockingConflicts, candidateInstructors, instructorAllowed, instructorBlocked } from "./instructor-rules";

const people = [
  { id: "m1", gender: "male" },
  { id: "f2", gender: "female" },
  { id: "f1", gender: "female" },
  { id: "o", gender: null },
];

describe("woman-instructor rule", () => {
  it("allows anyone unless the learner asked for a woman", () => {
    expect(instructorAllowed(false, "male")).toBe(true);
    expect(instructorAllowed(true, "male")).toBe(false);
    expect(instructorAllowed(true, null)).toBe(false);
    expect(instructorAllowed(true, "female")).toBe(true);
  });

  it("an explicit instructor is the only candidate, even for a learner who asked for a woman", () => {
    expect(candidateInstructors({ explicitId: "m1", preferredId: "f1", wantsFemale: true, instructors: people })).toEqual(["m1"]);
  });
  it("no preference: the learner's own instructor only", () => {
    expect(candidateInstructors({ preferredId: "m1", wantsFemale: false, instructors: people })).toEqual(["m1"]);
    expect(candidateInstructors({ wantsFemale: false, instructors: people })).toEqual([]);
  });
  it("asked for a woman: every woman, their own first, never a man", () => {
    expect(candidateInstructors({ preferredId: "f2", wantsFemale: true, instructors: people })).toEqual(["f2", "f1"]);
    expect(candidateInstructors({ preferredId: "m1", wantsFemale: true, instructors: people })).toEqual(["f1", "f2"]);
    expect(candidateInstructors({ wantsFemale: true, instructors: [people[0]!, people[3]!] })).toEqual([]);
  });
});

describe("conflict classification", () => {
  const busy: Conflict = { kind: "instructor_busy", lessonId: "x" };
  const carBusy: Conflict = { kind: "vehicle_busy", lessonId: "y" };
  it("instructor-side conflicts block taking a turn over", () => {
    expect(instructorBlocked([])).toBe(false);
    expect(instructorBlocked([carBusy, { kind: "outside_hours" }])).toBe(false);
    expect(instructorBlocked([{ kind: "instructor_on_leave" }])).toBe(true);
    expect(instructorBlocked([{ kind: "outside_shift" }])).toBe(true);
    expect(instructorBlocked([busy])).toBe(true);
  });
  it("a re-plan ignores clashes with lessons it has not applied yet, and hours/leave unless the instructor changes", () => {
    const pending = new Set(["x"]);
    expect(blockingConflicts([busy, carBusy], { instructorChanged: false, pendingLessonIds: pending })).toEqual([carBusy]);
    expect(blockingConflicts([busy], { instructorChanged: false, pendingLessonIds: new Set() })).toEqual([busy]);
    const soft: Conflict[] = [{ kind: "outside_shift" }, { kind: "instructor_on_leave" }, { kind: "outside_hours" }];
    expect(blockingConflicts(soft, { instructorChanged: false, pendingLessonIds: pending })).toEqual([]);
    expect(blockingConflicts(soft, { instructorChanged: true, pendingLessonIds: pending })).toHaveLength(3);
    expect(blockingConflicts([{ kind: "vehicle_unavailable" }], { instructorChanged: false, pendingLessonIds: pending })).toHaveLength(1);
  });
});
