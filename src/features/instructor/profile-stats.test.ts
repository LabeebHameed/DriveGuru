import { expect, it } from "vitest";
import { summarize, type StatLesson } from "./profile-stats";

// Sat 19 Dec 2026, 14:00 India time.
const now = new Date("2026-12-19T08:30:00Z");
const at = (iso: string) => new Date(iso + "+05:30");
const lesson = (over: Partial<StatLesson>): StatLesson => ({
  startsAt: at("2026-12-18T10:00:00"), durationMinutes: 45, status: "completed", driveStartedAt: null, driveEndedAt: null, studentId: "a", ...over,
});

it("counts this month's completed lessons, hours and distinct students", () => {
  const stats = summarize([
    lesson({}),
    lesson({ studentId: "b", startsAt: at("2026-12-02T09:00:00"), driveStartedAt: at("2026-12-02T09:02:00"), driveEndedAt: at("2026-12-02T09:32:00") }),
    lesson({ studentId: "c", startsAt: at("2026-11-30T09:00:00") }),
    lesson({ status: "scheduled", studentId: "d" }),
  ], now);
  expect(stats.lessons).toBe(2);
  expect(stats.hours).toBe(1.3); // 45 planned + 30 actual = 75 min
  expect(stats.students).toBe(2);
});

it("measures on-time over lessons that have a drive start only", () => {
  expect(summarize([lesson({})], now).onTimePct).toBeNull();
  const stats = summarize([
    lesson({ driveStartedAt: at("2026-12-18T10:03:00") }),
    lesson({ driveStartedAt: at("2026-12-18T10:12:00") }),
    lesson({}),
  ], now);
  expect(stats.onTimePct).toBe(50);
});

it("buckets this week's lessons Monday to Sunday and skips cancelled", () => {
  const stats = summarize([
    lesson({ startsAt: at("2026-12-14T09:00:00") }),
    lesson({ startsAt: at("2026-12-19T16:00:00"), status: "scheduled" }),
    lesson({ startsAt: at("2026-12-19T17:00:00"), status: "cancelled" }),
    lesson({ startsAt: at("2026-12-13T09:00:00") }),
  ], now);
  expect(stats.week).toEqual([1, 0, 0, 0, 0, 1, 0]);
  expect(stats.weekTotal).toBe(2);
  expect(stats.today).toBe(5);
});
