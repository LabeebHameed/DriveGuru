import { describe, expect, it } from "vitest";
import { followUpBucket, slotStart } from "./logic";

describe("followUpBucket", () => {
  const today = "2026-12-19";
  it("flags overdue and due-today open leads", () => {
    expect(followUpBucket({ followUpOn: "2026-12-18", status: "new" }, today)).toBe("overdue");
    expect(followUpBucket({ followUpOn: today, status: "contacted" }, today)).toBe("today");
    expect(followUpBucket({ followUpOn: "2026-12-20", status: "new" }, today)).toBeNull();
    expect(followUpBucket({ followUpOn: null, status: "new" }, today)).toBeNull();
  });
  it("ignores converted and lost leads", () => {
    expect(followUpBucket({ followUpOn: "2026-12-01", status: "converted" }, today)).toBeNull();
    expect(followUpBucket({ followUpOn: "2026-12-01", status: "lost" }, today)).toBeNull();
  });
});

describe("slotStart", () => {
  it("builds a local date", () => {
    const d = slotStart("2026-12-21", "07:30");
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 21, 7, 30]);
  });
});
