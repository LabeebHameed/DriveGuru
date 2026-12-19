import { describe, expect, it } from "vitest";
import { openings } from "./openings";

const day = new Date(2026, 11, 21);
const at = (h: number, m = 0) => new Date(2026, 11, 21, h, m);
const data: Parameters<typeof openings>[1] = {
  instructors: [
    { id: "morning", shift: "morning", onLeave: false },
    { id: "away", shift: "both", onLeave: true },
  ],
  vehicles: [
    { id: "car", type: "car", status: "available" },
    { id: "bike", type: "two_wheeler", status: "available" },
    { id: "garage", type: "car", status: "in_service" },
  ],
  lessons: [
    { startsAt: at(9), durationMinutes: 45, instructorId: "morning", vehicleId: "bike", status: "scheduled" },
    { startsAt: at(10), durationMinutes: 30, instructorId: "other", vehicleId: "car", status: "completed" },
    { startsAt: at(11), durationMinutes: 45, instructorId: "morning", vehicleId: "car", status: "cancelled" },
  ],
  enrollments: [{ type: "car", minutes: 45 }, { type: "car", minutes: 45 }],
};

describe("dispatch openings", () => {
  it("checks both resources, lesson length, the current time and the shift boundary", () => {
    const slots = openings(day, data, at(8, 6));
    expect(slots.map(s => s.start)).toEqual([495, 630, 645, 660, 675, 690, 705, 720, 735]);
    expect(slots[0]).toMatchObject({ instructors: ["morning"], vehicles: ["car"] });
  });
  it("offers no bookings without a compatible course or a vehicle", () => {
    expect(openings(day, { ...data, enrollments: [] }, day)).toEqual([]);
    expect(openings(day, { ...data, vehicles: data.vehicles.slice(1) }, day)).toEqual([]);
  });
});
