import { describe, expect, it } from "vitest";
import { SCHOOL } from "../geo/school";
import type { Busy } from "./reroute-plan";
import { placeOnRoute, routeSlots, type RouteSlotsInput, type SlotRoute } from "./route-slots";

const day = new Date(2026, 11, 21);
const at = (h: number, m = 0) => new Date(2026, 11, 21, h, m);
const near = (d: number) => ({ lat: SCHOOL.lat + d, lng: SCHOOL.lng });
const turn = (id: string, h: number, m: number, pickup = near(0.01)) => ({ id, startsAt: at(h, m), durationMinutes: 45, pickup });
const route = (id: string, vehicleId: string, lessons: SlotRoute["lessons"], over: Partial<SlotRoute> = {}): SlotRoute => ({ id, vehicleId, shift: "morning", status: "planned", instructorId: `i-${id}`, lessons, ...over });
const busyOf = (rs: SlotRoute[]): Busy[] => rs.flatMap((r) => r.lessons.map((l) => ({ lessonId: l.id, instructorId: r.instructorId!, vehicleId: r.vehicleId, from: l.startsAt, to: new Date(l.startsAt.getTime() + l.durationMinutes * 60_000) })));
const people = (ids: string[]) => ids.map((id) => ({ id, name: id, shift: "both" as const, onLeave: false }));

const base = (routes: SlotRoute[], over: Partial<RouteSlotsInput> = {}): RouteSlotsInput => ({
  day,
  durationMinutes: 45,
  pickup: near(0.011),
  routes,
  cars: [],
  instructors: people(routes.map((r) => r.instructorId!)),
  busy: busyOf(routes),
  ...over,
});

const two = (id: string, v: string) => route(id, v, [turn(`${id}a`, 7, 0), turn(`${id}b`, 7, 45)]);

describe("routeSlots", () => {
  it("offers the next back-to-back turn of each route with a free seat", () => {
    const slots = routeSlots(base([two("r1", "c1"), two("r2", "c2")]));
    expect(slots.map((s) => [s.routeId, s.startsAt.getTime(), s.ridersBefore, s.vehicleId])).toEqual([
      ["r1", at(8, 30).getTime(), 2, "c1"],
      ["r2", at(8, 30).getTime(), 2, "c2"],
    ]);
  });

  it("skips full routes, routes that would return after the shift, and instructors who are busy or on leave", () => {
    const full = route("full", "c1", [turn("a", 7, 0), turn("b", 7, 45), turn("c", 8, 30), turn("d", 9, 15)]);
    const late = route("late", "c2", [turn("l1", 10, 0), turn("l2", 10, 45), turn("l3", 11, 30)]);
    const leave = two("leave", "c3");
    const busyIns: Busy = { lessonId: "x", instructorId: "i-busy", vehicleId: null, from: at(8, 30), to: at(9, 15) };
    const busyR = two("busy", "c4");
    const slots = routeSlots(
      base([full, late, leave, busyR], {
        instructors: [...people(["i-full", "i-late", "i-busy"]), { id: "i-leave", name: "leave", shift: "both", onLeave: true }],
        busy: [...busyOf([full, late, leave, busyR]), busyIns],
      }),
    );
    expect(slots).toEqual([]);
  });

  it("falls back to the booked instructor when the route's own is unavailable", () => {
    const r = two("r1", "c1");
    const slots = routeSlots(base([r], { instructors: [{ id: "i-r1", name: "r1", shift: "both", onLeave: true }, ...people(["mine"])], preferredInstructorId: "mine" }));
    expect(slots[0]).toMatchObject({ routeId: "r1", instructorId: "mine" });
  });

  it("offers new-route times on a spare running car, never on a car that has a route that shift", () => {
    const r = two("r1", "c1");
    const slots = routeSlots(base([r], { cars: [{ id: "c1", odometerKm: 1 }, { id: "c2", odometerKm: 5 }], instructors: people(["i-r1", "free"]) }));
    const fresh = slots.filter((s) => s.routeId === null);
    expect(fresh.length).toBeGreaterThan(10);
    expect(fresh.filter((s) => s.shift === "morning").every((s) => s.vehicleId === "c2")).toBe(true);
    // The same car is a spare in the evening shift.
    expect(fresh.some((s) => s.shift === "evening")).toBe(true);
    expect(fresh.every((s) => (s.shift === "morning" ? s.startsAt >= at(6) && new Date(s.startsAt.getTime() + 45 * 60_000) <= at(13) : s.startsAt >= at(13)))).toBe(true);
  });

  it("a spare car that is busy at that time is not offered", () => {
    const busy: Busy[] = [{ lessonId: "z", instructorId: "other", vehicleId: "c2", from: at(7, 0), to: at(9, 0) }];
    const slots = routeSlots(base([], { cars: [{ id: "c2", odometerKm: 5 }], instructors: people(["free"]), busy })).filter((s) => s.shift === "morning");
    expect(slots.some((s) => s.startsAt < at(9) && new Date(s.startsAt.getTime() + 45 * 60_000) > at(7))).toBe(false);
    expect(slots.some((s) => s.startsAt.getTime() === at(9).getTime())).toBe(true);
  });

  it("an admin-chosen vehicle limits the offer to its route or a new route on it", () => {
    const slots = routeSlots(base([two("r1", "c1"), two("r2", "c2")], { vehicleId: "c2" }));
    expect(slots.map((s) => s.vehicleId)).toEqual(["c2"]);
  });

  it("does not offer times before notBefore", () => {
    expect(routeSlots(base([two("r1", "c1")], { notBefore: at(9) }))).toEqual([]);
  });
});

describe("placeOnRoute", () => {
  it("joins the route whose pickups are nearest when several fit", () => {
    const far = route("far", "c1", [turn("f1", 7, 0, near(0.05)), turn("f2", 7, 45, near(0.05))]);
    const close = route("close", "c2", [turn("c1", 7, 0, near(0.012)), turn("c2", 7, 45, near(0.012))]);
    const p = placeOnRoute({ ...base([far, close]), startsAt: at(8, 30) });
    expect(p).toMatchObject({ ok: true, slot: { routeId: "close", vehicleId: "c2", instructorId: "i-close" } });
  });

  it("starts a new route on a spare car when only a new-route slot fits", () => {
    const p = placeOnRoute({ ...base([two("r1", "c1")], { cars: [{ id: "spare", odometerKm: 1 }], instructors: people(["i-r1", "free"]) }), startsAt: at(10, 0), instructorId: "free" });
    expect(p).toMatchObject({ ok: true, slot: { routeId: null, vehicleId: "spare", instructorId: "free" } });
  });

  it("refuses with the next times that do fit", () => {
    const p = placeOnRoute({ ...base([two("r1", "c1"), two("r2", "c2")]), startsAt: at(9, 0) });
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.next.map((s) => s.startsAt.getTime())).toEqual([]);
    const q = placeOnRoute({ ...base([two("r1", "c1")]), startsAt: at(8, 0) });
    expect(q.ok).toBe(false);
    if (!q.ok) expect(q.next.map((s) => s.startsAt.getTime())).toEqual([at(8, 30).getTime()]);
  });

  it("an explicit instructor must be the one driving a new route", () => {
    const input = base([], { cars: [{ id: "spare", odometerKm: 1 }], instructors: people(["a", "b"]) });
    expect(placeOnRoute({ ...input, startsAt: at(9, 0), instructorId: "b" })).toMatchObject({ ok: true, slot: { instructorId: "b" } });
  });
});

describe("routeSlots: learner asked for a woman instructor", () => {
  const r1 = two("r1", "c1");
  const withWomen = (female: Record<string, boolean>) => people(["i-r1", "i-spare"]).map((p) => ({ ...p, female: female[p.id] ?? false }));

  it("offers only routes driven by a woman (and new routes with a woman)", () => {
    const input = (wantsFemale: boolean, female: Record<string, boolean>) =>
      base([r1], { cars: [{ id: "c2", odometerKm: 1 }], instructors: withWomen(female), wantsFemale });
    const joins = (slots: ReturnType<typeof routeSlots>) => slots.filter((s) => s.routeId === "r1").length;
    expect(joins(routeSlots(input(false, {})))).toBe(1);
    expect(joins(routeSlots(input(true, {})))).toBe(0);
    expect(joins(routeSlots(input(true, { "i-r1": true })))).toBe(1);
    const fresh = routeSlots(input(true, { "i-spare": true })).filter((s) => s.routeId === null);
    expect(fresh.length).toBeGreaterThan(0);
    expect(fresh.every((s) => s.instructorId === "i-spare")).toBe(true);
  });

  it("placeOnRoute refuses a time no woman can take", () => {
    const placed = placeOnRoute({ ...base([r1], { instructors: withWomen({}), wantsFemale: true }), startsAt: at(8, 30) });
    expect(placed.ok).toBe(false);
  });
});
