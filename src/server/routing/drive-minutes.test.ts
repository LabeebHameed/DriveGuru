import { describe, expect, it } from "vitest";
import { countedMinutes, courseDriveMinutes, todayDriveMinutes } from "./drive-minutes";

const at = (h: number, m = 0) => new Date(2026, 11, 21, h, m);
const lesson = (over: Record<string, unknown> = {}) => ({ kind: "course", status: "completed", durationMinutes: 45, driveStartedAt: null, driveEndedAt: null, ...over }) as Parameters<typeof todayDriveMinutes>[0][number];

describe("drive minutes", () => {
  it("counts logged minutes, else the booked ones", () => {
    expect(countedMinutes({ durationMinutes: 45, driveStartedAt: at(8), driveEndedAt: at(8, 43) })).toBe(43);
    expect(countedMinutes({ durationMinutes: 45, driveStartedAt: null, driveEndedAt: null })).toBe(45);
  });

  it("today: planned is booked, actual is null until a turn has ended", () => {
    expect(todayDriveMinutes([lesson({ status: "scheduled" })])).toEqual({ planned: 45, actual: null });
    expect(todayDriveMinutes([lesson({ driveStartedAt: at(8), driveEndedAt: at(8, 46) }), lesson({ status: "cancelled" }), lesson({ kind: "simulator" })])).toEqual({ planned: 45, actual: 46 });
  });

  it("course: done sums completed drives (simulators excluded), total is lessons x minutes", () => {
    const done = [lesson({ driveStartedAt: at(8), driveEndedAt: at(8, 44) }), lesson(), lesson({ status: "scheduled" }), lesson({ kind: "simulator" })];
    expect(courseDriveMinutes(done, { lessonCount: 20, lessonMinutes: 45 })).toEqual({ done: 44 + 45, total: 900 });
    expect(courseDriveMinutes([], { lessonCount: null, lessonMinutes: 60 })).toEqual({ done: 0, total: null });
  });
});
