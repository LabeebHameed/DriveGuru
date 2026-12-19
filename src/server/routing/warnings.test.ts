import { describe, expect, it } from "vitest";
import { departAt, returnAt } from "./depot";
import { lesson } from "./fixtures";
import type { Leg } from "./leg";
import type { RouteShift } from "./shift";
import { routeWarnings as check, type RouteTiming, type WarningStop } from "./warnings";

const leg = (durationMin: number): Leg => ({ distanceKm: durationMin / 2, durationMin });
const at = (h: number, m = 0) => new Date(2026, 11, 21, h, m);

/** Back-to-back 45 minute turns from `h`, each learner with a pickup leg and a drop leg of `drive` minutes. */
const turns = (n: number, h = 8, over: Partial<WarningStop> = {}) => Array.from({ length: n }, (_, i) => lesson(`s${i}`, h + Math.floor((i * 45) / 60), (i * 45) % 60, over));
const timing = (n: number, drive = 8, shift: RouteShift = "morning", back = 10): RouteTiming => ({
  pickupLegs: Array.from({ length: n }, () => leg(drive)),
  dropLegs: Array.from({ length: n }, () => leg(drive)),
  returnLeg: leg(back),
  shift,
});
const kinds = (w: { kind: string }[]) => w.map((x) => x.kind);

describe("routeWarnings: loop and size", () => {
  it("is quiet for a 4-learner route with room either side", () => {
    expect(check(turns(4), timing(4))).toEqual([]);
  });

  it("flags fewer than 3 learners as under filled, once, on the first stop", () => {
    const two = check(turns(2), timing(2));
    expect(two).toEqual([expect.objectContaining({ kind: "under_filled", lessonId: "s0", level: "warning" })]);
    expect(two[0]!.message).toMatch(/Only 2 learners/);
    expect(check(turns(1), timing(1))[0]!.message).toMatch(/Only 1 learner on/);
    expect(kinds(check(turns(3), timing(3)))).toEqual([]);
  });

  it("flags more than 4 learners as an over-capacity error (instructor plus four seats)", () => {
    expect(kinds(check(turns(4), timing(4)))).not.toContain("over_capacity");
    const five = check(turns(5), timing(5));
    expect(five).toEqual([expect.objectContaining({ kind: "over_capacity", level: "error", lessonId: "s0" })]);
    expect(five[0]!.message).toMatch(/5 learners.*seats 4/);
  });

  it("flags a car that would have to leave before the shift opens: first turn minus every pickup drive", () => {
    // 06:20 first turn, 3 pickups x 8 min = leaves 05:56
    const w = check(turns(3, 6).map((s, i) => (i === 0 ? { ...s, startsAt: at(6, 20) } : s)), timing(3));
    expect(w).toEqual([expect.objectContaining({ kind: "tight_gap", lessonId: "s0" })]);
    expect(w[0]!.message).toMatch(/leave the school at 05:56, before the shift starts at 06:00/);
  });

  it("accepts leaving exactly when the shift opens", () => {
    const stops = turns(3).map((s, i) => (i === 0 ? { ...s, startsAt: at(6, 24) } : s)); // 06:24 - 24 min = 06:00
    expect(check(stops, timing(3))).toEqual([]);
  });

  it("flags a late return: last turn end + every drop drive + the drive to the school", () => {
    // turns 11:00, 11:45, 12:30 -> end 13:15 > 13:00 already; use a case that only the drops push over
    const stops = [lesson("a", 10, 0), lesson("b", 10, 45), lesson("c", 11, 30)]; // ends 12:15
    expect(check(stops, timing(3, 8, "morning", 10))).toEqual([]); // 12:15 + 24 + 10 = 12:49
    const late = check(stops, timing(3, 12, "morning", 10)); // 12:15 + 36 + 10 = 13:01
    expect(late).toEqual([expect.objectContaining({ kind: "late_return", lessonId: "c" })]);
    expect(late[0]!.message).toMatch(/back at the school about 13:01, after the shift ends at 13:00/);
  });

  it("uses 13:00 to 20:00 for an evening route", () => {
    const stops = [lesson("a", 13, 5), lesson("b", 13, 50), lesson("c", 14, 35)];
    expect(kinds(check(stops, timing(3, 8, "evening")))).toEqual(["tight_gap"]); // leaves 12:41
    const eve = [lesson("a", 18, 0), lesson("b", 18, 45), lesson("c", 19, 30)]; // ends 20:15
    expect(kinds(check(eve, timing(3, 8, "evening")))).toEqual(["late_return"]);
  });

  it("works out when the car leaves and when it is back", () => {
    const stops = [lesson("a", 8, 0), lesson("b", 8, 45), lesson("c", 9, 30)]; // last ends 10:15
    expect(departAt(stops, timing(3).pickupLegs)).toEqual(at(7, 36)); // 08:00 - 24
    expect(returnAt(stops, timing(3).dropLegs, leg(10))).toEqual(at(10, 49)); // 10:15 + 24 + 10
    expect(returnAt(stops, timing(3).dropLegs, null)).toEqual(at(10, 39));
    expect(departAt([], [])).toBeNull();
    expect(returnAt([], [], null)).toBeNull();
  });
});

describe("routeWarnings: short drives", () => {
  const driven = (id: string, h: number, minutes: number) => lesson(id, h, 0, { driveStartedAt: at(h, 0), driveEndedAt: at(h, minutes) });

  it("flags a finished turn more than 5 minutes short of the lesson", () => {
    const stops = [driven("a", 8, 44), driven("b", 9, 39), lesson("c", 10)];
    const w = check(stops, timing(3));
    expect(w).toEqual([expect.objectContaining({ kind: "short_drive", lessonId: "b" })]);
    expect(w[0]!.message).toBe("A learner drove 39 of 45 minutes.");
  });

  it("allows exactly 5 minutes short, long turns, and turns not finished yet", () => {
    const stops = [driven("a", 8, 40), driven("b", 9, 50), lesson("c", 10, 0, { driveStartedAt: at(10, 0), driveEndedAt: null })];
    expect(check(stops, timing(3))).toEqual([]);
  });
});

describe("routeWarnings: per learner", () => {
  it("flags a missing pickup point and an out-of-area one", () => {
    const stops: WarningStop[] = [lesson("a", 8, 0, { pickupLat: null, pickupLng: null, pickupAddress: "Temple Road" }), { ...lesson("b", 8, 45), outsideArea: true }, lesson("c", 9, 30)];
    expect(kinds(check(stops, timing(3)))).toEqual(["no_pickup_point", "outside_area"]);
  });

  it("flags a car that does not suit the course", () => {
    const stops = [{ ...lesson("a", 8), courseVehicleType: "two_wheeler" as const, vehicleType: "car" as const }, lesson("b", 8, 45), lesson("c", 9, 30)];
    expect(kinds(check(stops, timing(3)))).toEqual(["vehicle_type_mismatch"]);
  });

  it("flags the same car on another route at an overlapping time, once", () => {
    const others = [{ routeKey: "r2", vehicleId: "car1", from: at(8, 30), to: at(9, 15) }];
    expect(check(turns(3), timing(3), others).filter((x) => x.kind === "vehicle_double_booked")).toHaveLength(1);
  });

  it("ignores other routes that use a different car or do not overlap", () => {
    const others = [
      { routeKey: "r2", vehicleId: "car2", from: at(8, 0), to: at(9, 0) },
      { routeKey: "r3", vehicleId: "car1", from: at(11, 0), to: at(12, 0) },
    ];
    expect(check(turns(3), timing(3), others)).toEqual([]);
  });
});
