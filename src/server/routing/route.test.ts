import { describe, expect, it } from "vitest";
import { lesson } from "./fixtures";
import { actualDriveMinutes, buildRoute, pickupOf } from "./route";
import { shiftOf } from "./shift";

const opts = { instructorId: "ins1", date: "2026-12-21", shift: "morning" } as const;

describe("shiftOf", () => {
  it("is morning before 13:00 and evening from 13:00", () => {
    expect(shiftOf(new Date(2026, 11, 21, 6, 0))).toBe("morning");
    expect(shiftOf(new Date(2026, 11, 21, 12, 59))).toBe("morning");
    expect(shiftOf(new Date(2026, 11, 21, 13, 0))).toBe("evening");
    expect(shiftOf(new Date(2026, 11, 21, 19, 30))).toBe("evening");
  });
});

describe("buildRoute", () => {
  it("keeps one instructor, date and shift, ordered by start time", () => {
    const route = buildRoute(
      [
        lesson("b", 9),
        lesson("a", 7),
        lesson("other-instructor", 8, 0, { instructorId: "ins2" }),
        lesson("evening", 15),
        lesson("other-day", 8, 0, { startsAt: new Date(2026, 11, 22, 8, 0) }),
      ],
      opts,
    );
    expect(route.map((l) => l.id)).toEqual(["a", "b"]);
  });

  it("drops simulator, theory and cancelled lessons", () => {
    const route = buildRoute([lesson("sim", 7, 0, { kind: "simulator" }), lesson("th", 8, 0, { kind: "theory" }), lesson("x", 9, 0, { status: "cancelled" }), lesson("ok", 10), lesson("ns", 11, 0, { status: "no_show" })], opts);
    expect(route.map((l) => l.id)).toEqual(["ok", "ns"]);
  });

  it("keeps a lesson with an address but no pin so it can be warned about", () => {
    const route = buildRoute([lesson("p", 7, 0, { pickupLat: null, pickupLng: null, pickupAddress: "Temple Road" })], opts);
    expect(route).toHaveLength(1);
    expect(pickupOf(route[0]!)).toBeNull();
  });

  it("leaves out learners who come to the school (no address, no pin)", () => {
    expect(buildRoute([lesson("school", 7, 0, { pickupLat: null, pickupLng: null, pickupAddress: null })], opts)).toEqual([]);
  });

  it("uses route_order when the admin set one", () => {
    const route = buildRoute([lesson("a", 7, 0, { routeOrder: 2 }), lesson("b", 8, 0, { routeOrder: 1 }), lesson("c", 9, 0, { routeOrder: 3 })], opts);
    expect(route.map((l) => l.id)).toEqual(["b", "a", "c"]);
  });

  it("puts unordered stops after ordered ones, by time", () => {
    const route = buildRoute([lesson("late", 11), lesson("early", 7), lesson("set", 9, 0, { routeOrder: 1 })], opts);
    expect(route.map((l) => l.id)).toEqual(["set", "early", "late"]);
  });

  it("never puts two-wheeler lessons on a route (a scooter carries no passengers)", () => {
    const lessons = [lesson("car", 7), lesson("scooter", 8, 0, { vehicleType: "two_wheeler" }), lesson("tw-course", 9, 0, { courseVehicleType: "two_wheeler" }), lesson("car2", 10)];
    expect(buildRoute(lessons, opts).map((l) => l.id)).toEqual(["car", "car2"]);
  });

  it("works out the actual drive minutes of a finished turn", () => {
    const at = (h: number, m: number) => new Date(2026, 11, 21, h, m);
    expect(actualDriveMinutes({ driveStartedAt: at(8, 0), driveEndedAt: at(8, 44) })).toBe(44);
    expect(actualDriveMinutes({ driveStartedAt: at(8, 0), driveEndedAt: new Date(at(8, 0).getTime() + 44.6 * 60_000) })).toBe(45);
    expect(actualDriveMinutes({ driveStartedAt: at(8, 0), driveEndedAt: null })).toBeNull();
    expect(actualDriveMinutes({})).toBeNull();
  });
});
