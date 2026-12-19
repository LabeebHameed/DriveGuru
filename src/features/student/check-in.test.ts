import { expect, test, vi } from "vitest";
import { CheckIns } from "./check-in";
import { dailyStats } from "./report";
import { stickerCode } from "./sticker";

const vehicleId = "de305d54-75b4-431b-adb2-eb6b9e546014";
const input = {
  student: "s", instructor: "i", lesson: "l", name: "Dawn",
  pickup: { vehicleId, label: "Gate", route: [], model: "Swift", registration: "123" },
};
const code = stickerCode(vehicleId);

test("only the enrolled student with the matching sticker starts once", () => {
  const store = new CheckIns();
  store.send(input, true);
  const record = store.current("s")!;
  expect(store.scan("s", record.id, code)).toBe("expired");
  expect(store.answer("other", record.id, true)).toBe(false);
  store.answer("s", record.id, true);
  expect(store.scan("other", record.id, code)).toBe("expired");
  expect(store.scan("s", "old", code)).toBe("expired");
  expect(store.scan("s", record.id, "123")).toBe("mismatch");
  expect(store.scan("s", record.id, stickerCode(vehicleId.replace("014", "015")))).toBe("mismatch");
  expect(record.phase).toBe("ready");
  expect(store.scan("s", record.id, code)).toBe("verified");
  expect(record.phase).toBe("started");
  expect(store.scan("s", record.id, code)).toBe("expired");
});

test("the same sticker works across lessons but never for a declined or expired check-in", () => {
  const store = new CheckIns();
  store.send(input, true);
  const first = store.current("s")!;
  store.answer("s", first.id, false);
  expect(store.scan("s", first.id, code)).toBe("expired");
  for (const lesson of ["a", "b", "c"]) {
    store.send({ ...input, lesson }, true);
    const record = store.current("s")!;
    store.answer("s", record.id, true);
    if (lesson === "c") {
      vi.spyOn(Date, "now").mockReturnValueOnce(record.expires);
      expect(store.scan("s", record.id, code)).toBe("expired");
      vi.restoreAllMocks();
    } else {
      expect(store.scan("s", record.id, code)).toBe("verified");
      store.clear("s", record.id);
    }
  }
});

test("daily totals use Pune dates and completed durations", () => {
  const row = { startsAt: new Date("2026-05-10T19:00Z"), durationMinutes: 45, status: "completed" };
  expect(dailyStats([row, { ...row, status: "scheduled" }], "2026-05-11")).toEqual({ count: 1, minutes: 45 });
});
