import { expect, test, vi } from "vitest";
import { CheckIns } from "./check-in";
import { dailyStats } from "./report";

const input = {
  student: "s", instructor: "i", lesson: "l", name: "Dawn",
  pickup: { label: "Gate", route: [], model: "Swift", registration: "123" },
};

test("only the assigned instructor can redeem the accepted request once", () => {
  const store = new CheckIns();
  store.send(input, true);
  const id = store.current("s")!.id;
  expect(store.answer("other", id, true)).toBe(false);
  expect(store.answer("s", id, true)).toBe(true);
  const token = store.current("s")!.token!;
  expect(store.scan("s", "other", "l", token)).toBe(false);
  expect(store.scan("s", "i", "other", token)).toBe(false);
  expect(store.scan("s", "i", "l", token)).toBe(true);
  expect(store.scan("s", "i", "l", token)).toBe(false);
});

test("declined and expired requests cannot be accepted", () => {
  const store = new CheckIns();
  store.send(input, true);
  const id = store.current("s")!.id;
  store.answer("s", id, false);
  expect(store.answer("s", id, true)).toBe(false);
  store.send(input, true);
  const next = store.current("s")!;
  vi.spyOn(Date, "now").mockReturnValueOnce(next.expires);
  expect(store.answer("s", next.id, true)).toBe(false);
  vi.restoreAllMocks();
});

test("daily totals use Pune dates and completed durations", () => {
  const row = { startsAt: new Date("2026-05-10T19:00Z"), durationMinutes: 45, status: "completed" };
  expect(dailyStats([row, { ...row, status: "scheduled" }], "2026-05-11")).toEqual({ count: 1, minutes: 45 });
});

test("an accepted code expires after two minutes", () => {
  const store = new CheckIns();
  store.send(input, true);
  const record = store.current("s")!;
  store.answer("s", record.id, true);
  vi.spyOn(Date, "now").mockReturnValueOnce(record.expires);
  expect(store.scan("s", "i", "l", record.token!)).toBe(false);
  vi.restoreAllMocks();
});

test("demo can decline, retry, scan and reset without touching a live request", async () => {
  const { demoCheckIns, simulateScan, startDemo } = await import("./demo");
  const { checkIns } = await import("./check-in");
  checkIns.send(input, true);
  const live = checkIns.current("s")!;
  startDemo("s", "Dawn");
  const first = demoCheckIns.current("s")!;
  demoCheckIns.answer("s", first.id, false);
  expect(simulateScan("s", first.id)).toBe(false);
  expect(startDemo("s", "Dawn")).toBe(true);
  const retry = demoCheckIns.current("s")!;
  demoCheckIns.answer("s", retry.id, true);
  expect(retry.image).toMatch(/^data:image\/svg\+xml/);
  expect(simulateScan("s", live.id)).toBe(false);
  expect(simulateScan("s", first.id)).toBe(false);
  expect(simulateScan("s", retry.id)).toBe(true);
  expect(retry.phase).toBe("started");
  expect(simulateScan("s", retry.id)).toBe(false);
  demoCheckIns.clear("s", retry.id);
  expect(demoCheckIns.current("s")).toBeUndefined();
  expect(live.phase).toBe("prompt");
  checkIns.clear("s", live.id);
});
