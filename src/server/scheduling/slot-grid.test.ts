import { describe, expect, it } from "vitest";
import { computeFreeSlots, gridStarts, parseYmd, type BusyLesson, type SlotInstructor } from "./slot-grid";

const day = new Date(2026, 11, 21);
const at = (h: number, m = 0) => new Date(2026, 11, 21, h, m);
const dawn: SlotInstructor = { id: "dawn", name: "Dawn", shift: "both", onLeave: false };
const sam: SlotInstructor = { id: "sam", name: "Sam", shift: "morning", onLeave: false };

describe("slot grid", () => {
  it("parses real dates only", () => {
    expect(parseYmd("2026-12-21")?.getDate()).toBe(21);
    expect(parseYmd("2026-02-30")).toBeNull();
    expect(parseYmd("nope")).toBeNull();
  });

  it("lays a 15-minute grid that ends by 8 PM", () => {
    const starts = gridStarts(day, 45);
    expect(starts[0]).toEqual(at(6));
    expect(starts[1]).toEqual(at(6, 15));
    expect(starts.at(-1)).toEqual(at(19, 15));
    expect(gridStarts(day, 30).at(-1)).toEqual(at(19, 30));
  });

  it("skips busy instructors and vehicles and honours shifts", () => {
    const busy: BusyLesson[] = [{ instructorId: "dawn", vehicleId: "v1", startsAt: at(7), durationMinutes: 45 }];
    const slots = computeFreeSlots({ day, durationMinutes: 45, instructors: [dawn, sam], vehicles: [{ id: "v1" }, { id: "v2" }], busy });
    const at7 = slots.filter((s) => s.startsAt.getTime() === at(7).getTime());
    // Dawn is busy, Sam is free and gets the other vehicle.
    expect(at7).toEqual([expect.objectContaining({ instructorId: "sam", vehicleId: "v2" })]);
    // 07:45 is free again for Dawn.
    expect(slots.some((s) => s.instructorId === "dawn" && s.startsAt.getTime() === at(7, 45).getTime())).toBe(true);
    // Sam (morning) cannot start a 45 minute lesson at 12:30.
    expect(slots.some((s) => s.instructorId === "sam" && s.startsAt.getTime() === at(12, 30).getTime())).toBe(false);
  });

  it("drops slots when every vehicle is booked or the instructor is on leave", () => {
    const busy: BusyLesson[] = [{ instructorId: "x", vehicleId: "v1", startsAt: at(8), durationMinutes: 45 }];
    const slots = computeFreeSlots({ day, durationMinutes: 30, instructors: [{ ...dawn, onLeave: true }], vehicles: [{ id: "v1" }], busy });
    expect(slots).toEqual([]);
    const noVehicle = computeFreeSlots({ day, durationMinutes: 30, instructors: [dawn], vehicles: [{ id: "v1" }], busy });
    expect(noVehicle.some((s) => s.startsAt.getTime() === at(8).getTime())).toBe(false);
    expect(noVehicle.some((s) => s.startsAt.getTime() === at(8, 45).getTime())).toBe(true);
  });

  it("prefers the learner's own instructor and vehicle, and hides the past", () => {
    const slots = computeFreeSlots({
      day,
      durationMinutes: 45,
      instructors: [dawn, sam],
      vehicles: [{ id: "v1" }, { id: "v2" }],
      busy: [],
      preferredInstructorId: "sam",
      preferredVehicleId: "v2",
      notBefore: at(9),
    });
    expect(slots[0]).toMatchObject({ startsAt: at(9), instructorId: "sam", vehicleId: "v2" });
    expect(slots.every((s) => s.startsAt >= at(9))).toBe(true);
  });
});
