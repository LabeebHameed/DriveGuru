import { describe, expect, it } from "vitest";
import { SCHOOL } from "../geo/school";
import { instructorCanTake, planReroute, routeTimes, type PlanInstructor, type Busy, type PlanLesson, type PlanRoute, type PlanVehicle, type RerouteInput } from "./reroute-plan";

const at = (h: number, m = 0) => new Date(2026, 11, 21, h, m);
const near = (dLat: number, dLng = 0) => ({ lat: SCHOOL.lat + dLat, lng: SCHOOL.lng + dLng });

const les = (id: string, h: number, m = 0, over: Partial<PlanLesson> = {}): PlanLesson => ({
  id,
  startsAt: at(h, m),
  durationMinutes: 45,
  instructorId: "i1",
  learnerId: `s-${id}`,
  pickup: near(0.01),
  ...over,
});
const route = (id: string, vehicleId: string, lessons: PlanLesson[], over: Partial<PlanRoute> = {}): PlanRoute => ({
  id,
  vehicleId,
  date: "2026-12-21",
  shift: "morning",
  status: "planned",
  instructorId: lessons[0]?.instructorId ?? null,
  lessons,
  ...over,
});
const car = (id: string, odometerKm = 1000, over: Partial<PlanVehicle> = {}): PlanVehicle => ({ id, type: "car", odometerKm, running: true, checkedOut: false, ...over });
const scooter = (id: string, odometerKm = 100, over: Partial<PlanVehicle> = {}): PlanVehicle => ({ id, type: "two_wheeler", odometerKm, running: true, checkedOut: false, ...over });
const busyOf = (routes: PlanRoute[]): Busy[] =>
  routes.flatMap((r) => r.lessons.map((l) => ({ lessonId: l.id, instructorId: l.instructorId, vehicleId: r.vehicleId, learnerId: l.learnerId, from: l.startsAt, to: new Date(l.startsAt.getTime() + l.durationMinutes * 60_000) })));

function run(routes: PlanRoute[], vehicles: PlanVehicle[], over: Partial<RerouteInput> = {}) {
  return planReroute({ vehicleId: "broken", vehicleType: "car", from: at(5), routes, vehicles, busy: busyOf(routes), ...over });
}

const three = () => [les("a", 7), les("b", 7, 45, { pickup: near(0.02) }), les("c", 8, 30, { pickup: near(0.03) })];

describe("planReroute: a car stops running", () => {
  it("moves the whole route to a spare car, keeping times and instructor", () => {
    const r = route("r1", "broken", three());
    const plan = run([r], [car("broken"), car("spare")]);
    expect(plan.cancelRoutes).toEqual(["r1"]);
    expect(plan.newRoutes).toEqual([{ key: "new:r1", fromRouteId: "r1", vehicleId: "spare", date: "2026-12-21", shift: "morning", plannedInstructorId: "i1" }]);
    expect(plan.moves.map((m) => [m.lessonId, m.toNewRoute, m.vehicleId, m.startsAt.getTime()])).toEqual(
      r.lessons.map((l) => [l.id, "new:r1", "spare", l.startsAt.getTime()]),
    );
    expect(plan.moves.every((m) => m.instructorId === undefined && m.pickupAt !== null)).toBe(true);
    expect(plan.rebook).toEqual([]);
  });

  it("prefers the planned instructor's usual car, otherwise the lowest odometer", () => {
    const r = route("r1", "broken", three());
    const cars = [car("broken"), car("high", 9000), car("low", 100), car("usual", 5000)];
    expect(run([r], cars, { usualCars: { i1: ["usual"] } }).newRoutes[0]!.vehicleId).toBe("usual");
    expect(run([r], cars).newRoutes[0]!.vehicleId).toBe("low");
  });

  it("never picks a car that is not running, checked out, not a car, on a route that shift, or busy at the time", () => {
    const other = route("r2", "onroute", [les("x", 7, 0, { instructorId: "i2" })]);
    const r = route("r1", "broken", three());
    const cars = [
      car("broken"),
      car("down", 1, { running: false }),
      car("out", 2, { checkedOut: true }),
      scooter("scoot", 3),
      car("onroute", 4),
      car("busy", 5),
      car("fine", 9000),
    ];
    const busy = [...busyOf([r, other]), { lessonId: "z", instructorId: "i9", vehicleId: "busy", from: at(7, 30), to: at(8, 15) }];
    expect(run([r, other], cars, { busy }).newRoutes[0]!.vehicleId).toBe("fine");
  });

  it("a spare used by one route is not offered to the next route of the same shift", () => {
    const a = route("r1", "broken", three());
    const b = route("r1b", "broken", three().map((l) => ({ ...l, id: `${l.id}2`, learnerId: `s2-${l.id}` })), { date: "2026-12-22" });
    const c = route("r1c", "broken", [les("p", 9, 0, { instructorId: "i3" })], { shift: "morning" });
    // Same date+shift as `a`: the only spare goes to the first route; the second is split into that new route (a free seat).
    const plan = run([a, c], [car("broken"), car("spare")]);
    expect(plan.newRoutes.map((n) => n.fromRouteId)).toEqual(["r1"]);
    expect(plan.moves.find((m) => m.lessonId === "p")).toMatchObject({ toNewRoute: "new:r1", startsAt: at(9, 15) });
    expect(plan.rebook).toEqual([]);
    // A different day can reuse it.
    const d = run([a, b], [car("broken"), car("spare")]);
    expect(d.newRoutes.map((n) => n.fromRouteId)).toEqual(["r1", "r1b"]);
  });

  it("leaves an active route on the broken car alone (admin handles learners on board)", () => {
    const r = route("r1", "broken", three(), { status: "active" });
    const plan = run([r], [car("broken"), car("spare")]);
    expect(plan.skipped).toEqual([{ routeId: "r1", reason: "active" }]);
    expect(plan.cancelRoutes).toEqual([]);
    expect(plan.moves).toEqual([]);
  });

  it("ignores routes on other cars and cancels an empty route without moving anything", () => {
    const fine = route("ok", "other", three());
    const empty = route("e", "broken", []);
    const plan = run([fine, empty], [car("broken"), car("other")]);
    expect(plan.cancelRoutes).toEqual(["e"]);
    expect(plan.moves).toEqual([]);
    expect(plan.newRoutes).toEqual([]);
  });
});

describe("planReroute: no spare car, split into other routes", () => {
  const cars = [car("broken"), car("c4"), car("c5")];

  it("places each turn after the target route's last turn, back to back, with the target's instructor", () => {
    const broken = route("r1", "broken", [les("a", 7, 0, { pickup: near(0.0101) }), les("b", 7, 45, { pickup: near(0.05) }), les("c", 8, 30, { pickup: near(0.05, 0.01) })]);
    const t4 = route("r4", "c4", [les("x", 7, 0, { instructorId: "i4", pickup: near(0.01) }), les("y", 7, 45, { instructorId: "i4", pickup: near(0.011) })]);
    const t5 = route("r5", "c5", [les("p", 7, 0, { instructorId: "i5", pickup: near(0.05) }), les("q", 7, 45, { instructorId: "i5", pickup: near(0.051) })]);
    const plan = run([broken, t4, t5], cars);
    const move = (id: string) => plan.moves.find((m) => m.lessonId === id)!;
    // a is closest to r4's pickups; b and c to r5's.
    expect([move("a").toRouteId, move("b").toRouteId, move("c").toRouteId]).toEqual(["r4", "r5", "r5"]);
    expect(move("a").startsAt).toEqual(at(8, 30));
    expect(move("a").instructorId).toBe("i4");
    expect(move("b").startsAt).toEqual(at(8, 30));
    expect(move("c").startsAt).toEqual(at(9, 15));
    expect(plan.cancelRoutes).toEqual(["r1"]);
    expect(plan.newRoutes).toEqual([]);
    expect(plan.rebook).toEqual([]);
    expect(move("a").pickupAt).not.toBeNull();
  });

  it("never exceeds four riders on a route", () => {
    const broken = route("r1", "broken", three());
    const full = route("r4", "c4", [les("x", 7, 0, { instructorId: "i4" }), les("y", 7, 45, { instructorId: "i4" }), les("z", 8, 30, { instructorId: "i4" }), les("w", 9, 15, { instructorId: "i4" })]);
    const three5 = route("r5", "c5", [les("p", 7, 0, { instructorId: "i5" }), les("q", 7, 45, { instructorId: "i5" }), les("o", 8, 30, { instructorId: "i5" })]);
    const plan = run([broken, full, three5], cars);
    expect(plan.moves.map((m) => m.toRouteId)).toEqual(["r5"]);
    expect(plan.rebook.map((r) => r.lessonId)).toEqual(["b", "c"]);
  });

  it("needs_rebooking when the new turn would end after the shift closes", () => {
    const broken = route("r1", "broken", [les("a", 7), les("b", 7, 45), les("c", 8, 30)]);
    const late = route("r4", "c4", [les("x", 10, 0, { instructorId: "i4" }), les("y", 10, 45, { instructorId: "i4" }), les("z", 11, 30, { instructorId: "i4" })]);
    const plan = run([broken, late], [car("broken"), car("c4")]);
    // z ends 12:15; one more turn ends 13:00 and the drops push the return past 13:00.
    expect(plan.moves).toEqual([]);
    expect(plan.rebook.map((r) => r.lessonId)).toEqual(["a", "b", "c"]);
  });

  it("does not place a turn where the target instructor or car is already booked, or the learner has another lesson", () => {
    const broken = route("r1", "broken", [les("a", 7), les("b", 7, 45), les("c", 8, 30)]);
    const t4 = route("r4", "c4", [les("x", 7, 0, { instructorId: "i4" }), les("y", 7, 45, { instructorId: "i4" }), les("z", 8, 30, { instructorId: "i4" })]);
    const busy: Busy[] = [
      ...busyOf([broken, t4]),
      { lessonId: "i4-other", instructorId: "i4", vehicleId: null, from: at(9, 15), to: at(10, 0) },
    ];
    const plan = planReroute({ vehicleId: "broken", vehicleType: "car", from: at(5), routes: [broken, t4], vehicles: [car("broken"), car("c4")], busy });
    expect(plan.moves).toEqual([]);
    expect(plan.rebook).toHaveLength(3);

    const carBusy: Busy[] = [...busyOf([broken, t4]), { lessonId: "other-car", instructorId: "i9", vehicleId: "c4", from: at(9, 0), to: at(9, 30) }];
    expect(planReroute({ vehicleId: "broken", vehicleType: "car", from: at(5), routes: [broken, t4], vehicles: [car("broken"), car("c4")], busy: carBusy }).moves).toEqual([]);

    const learnerBusy: Busy[] = [...busyOf([broken, t4]), { lessonId: "a-other", instructorId: "i9", vehicleId: null, learnerId: "s-a", from: at(9, 15), to: at(10, 0) }];
    const l = planReroute({ vehicleId: "broken", vehicleType: "car", from: at(5), routes: [broken, t4], vehicles: [car("broken"), car("c4")], busy: learnerBusy });
    expect(l.rebook.map((r) => r.lessonId)).toContain("a");
  });

  it("does not place a turn in the past", () => {
    const broken = route("r1", "broken", [les("a", 7), les("b", 7, 45), les("c", 8, 30)]);
    const t4 = route("r4", "c4", [les("x", 6, 30, { instructorId: "i4" }), les("y", 7, 15, { instructorId: "i4" }), les("z", 8, 0, { instructorId: "i4" })]);
    const plan = run([broken, t4], [car("broken"), car("c4")], { from: at(9) });
    expect(plan.moves[0]!.startsAt).toEqual(at(9));
  });

  it("only uses routes of the same date and shift, on running cars", () => {
    const broken = route("r1", "broken", three());
    const evening = route("e", "c4", [les("x", 14, 0, { instructorId: "i4" }), les("y", 14, 45, { instructorId: "i4" }), les("z", 15, 30, { instructorId: "i4" })], { shift: "evening" });
    const tomorrow = route("t", "c5", [les("p", 7, 0, { instructorId: "i5" }), les("q", 7, 45, { instructorId: "i5" }), les("o", 8, 30, { instructorId: "i5" })], { date: "2026-12-22" });
    const down = route("d", "c6", [les("m", 7, 0, { instructorId: "i6" }), les("n", 7, 45, { instructorId: "i6" }), les("k", 8, 30, { instructorId: "i6" })]);
    const plan = run([broken, evening, tomorrow, down], [car("broken"), car("c4", 1, { checkedOut: true }), car("c5", 1, { checkedOut: true }), car("c6", 1, { running: false })]);
    expect(plan.moves).toEqual([]);
    expect(plan.rebook).toHaveLength(3);
  });

  it("a learner placed on a route counts as a rider for the next one", () => {
    const broken = route("r1", "broken", [les("a", 7), les("b", 7, 45), les("c", 8, 30)]);
    const t4 = route("r4", "c4", [les("x", 7, 0, { instructorId: "i4" }), les("y", 7, 45, { instructorId: "i4" }), les("z", 8, 30, { instructorId: "i4" })]);
    const plan = run([broken, t4], [car("broken"), car("c4")]);
    expect(plan.moves.map((m) => m.lessonId)).toEqual(["a"]);
    expect(plan.rebook.map((r) => r.lessonId)).toEqual(["b", "c"]);
  });
});

describe("planReroute: a scooter stops running", () => {
  const classes = [les("a", 9, 0, { durationMinutes: 30, pickup: null }), les("b", 9, 30, { durationMinutes: 30, pickup: null })];
  const scooterRun = (vehicles: PlanVehicle[], busy: Busy[] = [], lessons = classes) =>
    planReroute({ vehicleId: "s1", vehicleType: "two_wheeler", from: at(5), routes: [], scooterLessons: lessons, vehicles, busy });

  it("moves each class to a spare running scooter at the same time, same instructor", () => {
    const plan = scooterRun([scooter("s1"), scooter("s2", 500), scooter("s3", 50)]);
    expect(plan.moves.map((m) => [m.lessonId, m.vehicleId, m.startsAt.getTime(), m.instructorId])).toEqual([
      ["a", "s3", at(9).getTime(), undefined],
      ["b", "s3", at(9, 30).getTime(), undefined],
    ]);
    expect(plan.newRoutes).toEqual([]);
    expect(plan.cancelRoutes).toEqual([]);
    expect(plan.rebook).toEqual([]);
  });

  it("skips scooters that are not running, are cars, or are busy at that time", () => {
    const busy: Busy[] = [{ lessonId: "o", instructorId: "i9", vehicleId: "s3", from: at(9, 15), to: at(9, 45) }];
    const plan = scooterRun([scooter("s1"), scooter("s2", 500, { running: false }), scooter("s3", 50), car("c1", 1), scooter("s4", 900)], busy);
    expect(plan.moves.map((m) => [m.lessonId, m.vehicleId])).toEqual([
      ["a", "s4"],
      ["b", "s4"],
    ]);
  });

  it("a class goes to needs_rebooking when no scooter is free; two classes do not take the same scooter at once", () => {
    const overlap = [les("a", 9, 0, { durationMinutes: 30, pickup: null }), les("b", 9, 0, { durationMinutes: 30, pickup: null, instructorId: "i2", learnerId: "s-b" })];
    const plan = scooterRun([scooter("s1"), scooter("s2")], [], overlap);
    expect(plan.moves.map((m) => m.lessonId)).toEqual(["a"]);
    expect(plan.rebook).toEqual([{ lessonId: "b", fromRouteId: null }]);
    expect(scooterRun([scooter("s1")]).rebook.map((r) => r.lessonId)).toEqual(["a", "b"]);
  });
});

describe("routeTimes", () => {
  const m = () => 5;
  it("departs before the first turn by all pickup legs and returns after drops and the school leg", () => {
    const stops = [
      { startsAt: at(7), durationMinutes: 45, pickup: near(0.01) },
      { startsAt: at(7, 45), durationMinutes: 45, pickup: near(0.02) },
    ];
    const t = routeTimes(stops, m);
    expect(t.departAt).toEqual(at(6, 50));
    expect(t.pickupAt).toEqual([at(6, 55), at(7, 0)]);
    expect(t.returnAt).toEqual(new Date(at(8, 30).getTime() + 15 * 60_000));
  });

  it("is empty without stops and null for a stop with no pin", () => {
    expect(routeTimes([], m)).toEqual({ pickupAt: [], departAt: null, returnAt: null });
    expect(routeTimes([{ startsAt: at(7), durationMinutes: 45, pickup: null }], m).pickupAt).toEqual([null]);
  });
});

describe("planReroute: who may take a turn over", () => {
  const cars = [car("broken"), car("c4")];
  const person = (over: Partial<PlanInstructor> = {}): PlanInstructor => ({ female: false, shift: "both", leave: [], ...over });
  const setup = (wantsFemale: boolean) => {
    const broken = route("r1", "broken", [les("a", 7, 0, { wantsFemale })]);
    const target = route("r4", "c4", [les("x", 7, 0, { instructorId: "i4" }), les("y", 7, 45, { instructorId: "i4" })]);
    return [broken, target];
  };

  it("a learner who asked for a woman is only moved onto a woman's route", () => {
    const man = run(setup(true), cars, { instructors: { i1: person({ female: true }), i4: person({ female: false }) } });
    expect(man.moves).toEqual([]);
    expect(man.rebook).toEqual([{ lessonId: "a", fromRouteId: "r1" }]);
    const woman = run(setup(true), cars, { instructors: { i1: person(), i4: person({ female: true }) } });
    expect(woman.moves.map((m) => [m.lessonId, m.toRouteId, m.instructorId])).toEqual([["a", "r4", "i4"]]);
    // No preference: a man is fine.
    expect(run(setup(false), cars, { instructors: { i4: person() } }).moves).toHaveLength(1);
  });

  it("an unknown instructor cannot take a learner who asked for a woman", () => {
    expect(run(setup(true), cars).rebook.map((r) => r.lessonId)).toEqual(["a"]);
  });

  it("does not move a turn onto an instructor who is on leave that day, off shift, or past school hours", () => {
    const leave = run(setup(false), cars, { instructors: { i4: person({ leave: [{ from: "2026-12-20", to: "2026-12-21" }] }) } });
    expect(leave.moves).toEqual([]);
    expect(leave.rebook.map((r) => r.lessonId)).toEqual(["a"]);
    // The new turn is 8:30-9:15: a shift that only starts at 13:00 cannot take it.
    expect(run(setup(false), cars, { instructors: { i4: person({ shift: "evening" }) } }).rebook).toHaveLength(1);
    expect(run(setup(false), cars, { instructors: { i4: person({ leave: [{ from: "2026-12-22", to: "2026-12-23" }] }) } }).moves).toHaveLength(1);
  });

  it("instructorCanTake: pure rule", () => {
    const at830 = at(8, 30);
    expect(instructorCanTake(undefined, "i", {}, at830, 45)).toBe(true);
    expect(instructorCanTake(undefined, "i", { wantsFemale: true }, at830, 45)).toBe(false);
    expect(instructorCanTake({ i: person({ female: true }) }, "i", { wantsFemale: true }, at830, 45)).toBe(true);
    expect(instructorCanTake({ i: person() }, "i", {}, at(19, 30), 45)).toBe(false);
  });
});
