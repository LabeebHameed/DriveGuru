import { describe, expect, it } from "vitest";
import { traceFine, type TraceLesson } from "./fines";

const lesson = (o: Partial<TraceLesson> = {}): TraceLesson => ({
  id: "l1",
  vehicleId: "v1",
  instructorId: "i1",
  studentId: "s1",
  startsAt: new Date("2026-12-19T07:00:00Z"),
  durationMinutes: 45,
  status: "scheduled",
  ...o,
});

describe("traceFine", () => {
  it("matches inside the lesson window, start inclusive and end exclusive", () => {
    expect(traceFine("v1", new Date("2026-12-19T07:00:00Z"), [lesson()])).toEqual({ lessonId: "l1", instructorId: "i1", studentId: "s1" });
    expect(traceFine("v1", new Date("2026-12-19T07:44:59Z"), [lesson()])).not.toBeNull();
    expect(traceFine("v1", new Date("2026-12-19T07:45:00Z"), [lesson()])).toBeNull();
    expect(traceFine("v1", new Date("2026-12-19T06:59:00Z"), [lesson()])).toBeNull();
  });
  it("ignores other vehicles and cancelled lessons", () => {
    const t = new Date("2026-12-19T07:10:00Z");
    expect(traceFine("v2", t, [lesson()])).toBeNull();
    expect(traceFine("v1", t, [lesson({ status: "cancelled" })])).toBeNull();
    expect(traceFine("v1", t, [lesson({ status: "completed" })])).not.toBeNull();
  });
});
