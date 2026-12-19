import { describe, expect, it } from "vitest";
import { findDayIssues, type DayLesson } from "./day-issues";

const at = (h: number, m = 0) => new Date(2026, 11, 21, h, m);
const lesson = (id: string, over: Partial<DayLesson>): DayLesson => ({
  id,
  instructorId: "dawn",
  vehicleId: "v1",
  startsAt: at(7),
  durationMinutes: 45,
  status: "scheduled",
  ...over,
});
const none = { instructorsOnLeave: new Set<string>(), unavailableVehicles: new Set<string>() };

describe("findDayIssues", () => {
  it("is empty for a clean day", () => {
    expect(findDayIssues([lesson("a", {}), lesson("b", { startsAt: at(7, 45) })], none).size).toBe(0);
  });
  it.each(["theory", "simulator"])("allows %s without a vehicle", (kind) => {
    expect(findDayIssues([lesson("a", { kind, vehicleId: null })], none).size).toBe(0);
  });
  it("flags leave, broken vehicles and missing vehicles", () => {
    const out = findDayIssues(
      [lesson("a", {}), lesson("b", { vehicleId: null, instructorId: "sam" })],
      { instructorsOnLeave: new Set(["dawn"]), unavailableVehicles: new Set(["v1"]) },
    );
    expect(out.get("a")).toEqual(["Instructor on leave", "Vehicle unavailable"]);
    expect(out.get("b")).toEqual(["No vehicle"]);
  });
  it("flags double-booked instructors and vehicles, ignoring cancelled lessons", () => {
    const out = findDayIssues(
      [lesson("a", {}), lesson("b", { startsAt: at(7, 30), vehicleId: "v2" }), lesson("c", { startsAt: at(7, 15), instructorId: "sam" }), lesson("d", { status: "cancelled" })],
      none,
    );
    expect(out.get("a")).toEqual(["Instructor double-booked", "Vehicle double-booked"]);
    expect(out.get("b")).toEqual(["Instructor double-booked"]);
    expect(out.get("d")).toBeUndefined();
  });
});
