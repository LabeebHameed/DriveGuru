import { describe, expect, it } from "vitest";
import { etaForStop } from "./eta";
import { lesson } from "./fixtures";

const leg = (durationMin: number) => ({ distanceKm: durationMin / 2, durationMin });
const at = (h: number, m = 0) => new Date(2026, 11, 21, h, m);
const school = { lat: 10.227, lng: 76.196 };
// Three learners, turns 08:00, 08:45, 09:30; homes at increasing distance from the school.
const route = (over: (i: number) => Record<string, unknown> = () => ({})) => [
  lesson("a", 8, 0, { pickupLat: 10.23, pickupLng: 76.2, ...over(0) }),
  lesson("b", 8, 45, { pickupLat: 10.24, pickupLng: 76.21, ...over(1) }),
  lesson("c", 9, 30, { pickupLat: 10.25, pickupLng: 76.22, ...over(2) }),
];
const legs = [leg(5), leg(6), leg(7)]; // pickup legs, 18 minutes in all

describe("etaForStop", () => {
  it("returns nothing for a finished route", () => {
    const done = route(() => ({ stopStatus: "done" }));
    expect(etaForStop(done, null, at(11), legs)).toEqual([]);
  });

  it("before the car leaves: it departs at first turn minus all pickups, and pickups follow the planned legs", () => {
    const eta = etaForStop(route(), null, at(6, 0), legs);
    // departs 07:42; pickups 07:47, 07:53, 08:00
    expect(eta.map((e) => e.pickupEtaAt)).toEqual([at(7, 47), at(7, 53), at(8, 0)]);
  });

  it("each turn starts at its booked start when everyone is on time, never early", () => {
    const eta = etaForStop(route(), null, at(6, 0), legs);
    expect(eta.map((e) => e.driveTurnAt)).toEqual([at(8, 0), at(8, 45), at(9, 30)]);
    expect(eta.map((e) => e.stopsAhead)).toEqual([0, 1, 2]);
    expect(eta[0]!.etaAt).toEqual(eta[0]!.pickupEtaAt);
  });

  it("a late pickup pushes the first turn, and every turn after it", () => {
    // 08:10 and the car is still at the school: pickups 08:15, 08:21, 08:28 -> turns 08:28, 09:13, 09:58
    const eta = etaForStop(route(), school, at(8, 10), legs);
    const first = eta[0]!.pickupEtaAt!;
    expect(first.getTime()).toBeGreaterThan(at(8, 10).getTime());
    expect(eta[0]!.driveTurnAt!.getTime()).toBe(eta[2]!.pickupEtaAt!.getTime());
    expect(eta[1]!.driveTurnAt!.getTime() - eta[0]!.driveTurnAt!.getTime()).toBe(45 * 60_000);
    expect(eta[2]!.driveTurnAt!.getTime() - eta[1]!.driveTurnAt!.getTime()).toBe(45 * 60_000);
  });

  it("a learner already in the car has no pickup ETA; turns still wait until everyone is collected", () => {
    const eta = etaForStop(route((i) => (i === 0 ? { stopStatus: "boarded" } : {})), null, at(7, 50), legs);
    expect(eta[0]).toMatchObject({ lessonId: "a", pickupEtaAt: null });
    expect(eta[1]!.pickupEtaAt).not.toBeNull();
    // b and c are still to be collected (6 + 7 min after 07:50): 08:03, later than a's booked 08:00
    expect(eta[0]!.driveTurnAt).toEqual(at(8, 3));
    expect(eta[2]!.pickupEtaAt).toEqual(at(8, 3));
  });

  it("while someone drives, the next turn starts when theirs ends (never before its booked start)", () => {
    const stops = route((i) => (i === 0 ? { stopStatus: "driving", driveStartedAt: at(8, 5) } : { stopStatus: "boarded" }));
    // a drove from 08:05 -> expected end 08:50; b's booked 08:45 -> 08:50; c 09:35
    const eta = etaForStop(stops, null, at(8, 20), legs);
    expect(eta.map((e) => e.lessonId)).toEqual(["b", "c"]); // the one driving is not listed
    expect(eta.map((e) => e.driveTurnAt)).toEqual([at(8, 50), at(9, 35)]);
    expect(eta.map((e) => e.stopsAhead)).toEqual([1, 2]);
    expect(eta.every((e) => e.pickupEtaAt === null)).toBe(true);
  });

  it("uses what actually happened for turns that are over", () => {
    const stops = route((i) => (i === 0 ? { stopStatus: "driven", driveStartedAt: at(8, 0), driveEndedAt: at(8, 52) } : { stopStatus: "boarded" }));
    // a ran 7 minutes over (ended 08:52): b starts 08:52, c 09:37
    const eta = etaForStop(stops, null, at(8, 53), legs);
    expect(eta.map((e) => e.driveTurnAt)).toEqual([at(8, 53), at(9, 38)]); // not in the past: now is 08:53
  });

  it("adds the drive from the car to the first waiting pickup when the car is out", () => {
    const stops = [lesson("a", 8, 0, { pickupLat: 10.28, pickupLng: 76.2 }), lesson("b", 8, 45), lesson("c", 9, 30)];
    // ~5.9 km straight line from the car -> ~19 minutes at 25 km/h
    const eta = etaForStop(stops, { lat: 10.227, lng: 76.2 }, at(7, 30), [leg(5), leg(5), leg(5)], [0, 1, 2]);
    const first = eta.find((e) => e.lessonId === "a")!;
    const minutes = (first.pickupEtaAt!.getTime() - at(7, 30).getTime()) / 60_000;
    expect(minutes).toBeGreaterThan(15);
    expect(minutes).toBeLessThan(25);
  });
});
