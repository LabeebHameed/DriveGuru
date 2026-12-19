import { expect, test, vi } from "vitest";
import { CheckIns } from "./check-in";
import { dailyStats } from "./report";
import { schoolBounds } from "./report";

const input = {
  student: "s", instructor: "i", lesson: "l", name: "Dawn",
  pickup: { vehicleId: "car", assigned: "first", label: "Gate", route: [], model: "Swift", registration: "123" },
};

test("only the addressed student can respond, with a new invitation after a decline", () => {
  const store = new CheckIns();
  store.send(input, true);
  const record = store.current("s")!;
  expect(store.answer("other", record.id, true)).toBe(false);
  expect(store.answer("s", record.id, false)).toBe(true);
  expect(store.answer("s", record.id, true)).toBe(false);
  expect(store.send(input, true)).toBe(true);
  const second = store.current("s")!;
  expect(store.answer("s", second.id, true)).toBe(true);
  expect(store.send(input, true)).toBe(false);
  expect(second.phase).toBe("ready");
  store.clear("s", record.id);
  expect(store.current("s")).toBe(second);
});

test("reassigning a vehicle invalidates the old invitation and new invitations expire", () => {
  const store = new CheckIns();
  store.send(input, true);
  const first = store.current("s")!;
  expect(store.send({...input, pickup: {...input.pickup, assigned: "second"}}, true)).toBe(true);
  expect(store.answer("s", first.id, true)).toBe(false);
  const record = store.current("s")!;
  vi.spyOn(Date, "now").mockReturnValueOnce(record.expires);
  expect(store.answer("s", record.id, true)).toBe(false);
  vi.restoreAllMocks();
});

test("instructors and students use Pune midnight even on a UTC server", () => {
  expect(schoolBounds(new Date("2026-05-10T19:00Z")).start.toISOString()).toBe("2026-05-10T18:30:00.000Z");
});

test("daily totals use Pune dates and completed durations", () => {
  const row = { startsAt: new Date("2026-05-10T19:00Z"), durationMinutes: 45, status: "completed" };
  expect(dailyStats([row, { ...row, status: "scheduled" }], "2026-05-11")).toEqual({ count: 1, minutes: 45 });
});

test("nearby alerts cannot open the scanner or replace an arrival", () => {
  const store = new CheckIns();
  expect(store.send(input, false)).toBe(true);
  const nearby = store.current("s")!;
  expect(nearby.phase).toBe("waiting");
  expect(store.answer("s", nearby.id, true)).toBe(false);
  expect(store.send(input, false)).toBe(false);
  expect(store.send(input, true)).toBe(true);
  expect(store.current("s")?.phase).toBe("prompt");
  expect(store.send(input, false)).toBe(false);
  expect(store.answer("s", nearby.id, true)).toBe(false);
});
