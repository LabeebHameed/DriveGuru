import { describe, expect, it } from "vitest";
import { countUsed, lessonsLeft, usageNote } from "./lessons-left";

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

describe("countUsed", () => {
  it("counts completed, late cancellations and no-shows, not early cancels or scheduled", () => {
    const rows = [
      { status: "completed", lateCancel: false },
      { status: "completed", lateCancel: false },
      { status: "cancelled", lateCancel: true },
      { status: "cancelled", lateCancel: false },
      { status: "no_show", lateCancel: false },
      { status: "scheduled", lateCancel: false },
    ];
    expect(countUsed(rows)).toEqual({ completed: 2, lateCancelled: 1, noShows: 1, used: 4 });
  });

  it("lowers lessons left while done stays the completed count", () => {
    const { completed, used } = countUsed([
      { status: "completed", lateCancel: false },
      { status: "cancelled", lateCancel: true },
    ]);
    expect(lessonsLeft(10, completed, used)).toEqual({ total: 10, done: 1, left: 8 });
  });
});

describe("usageNote", () => {
  it("explains what was counted", () => {
    expect(usageNote(1, 0)).toBe("1 late cancel counted");
    expect(usageNote(2, 1)).toBe("2 late cancels and 1 no-show counted");
    expect(usageNote(0, 0)).toBe("");
  });
});
