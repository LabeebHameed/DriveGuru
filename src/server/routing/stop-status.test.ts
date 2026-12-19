import { describe, expect, it } from "vitest";
import { drivingStop, isInCar, isOpenStop, nextStopStatus, stopToActivate } from "./stop-status";

describe("nextStopStatus", () => {
  it("walks pending -> en_route -> boarded -> driving -> driven -> done", () => {
    expect(nextStopStatus("pending", "start")).toBe("en_route");
    expect(nextStopStatus("en_route", "scan")).toBe("boarded");
    expect(nextStopStatus("boarded", "drive_start")).toBe("driving");
    expect(nextStopStatus("driving", "drive_end")).toBe("driven");
    expect(nextStopStatus("driven", "drop")).toBe("done");
  });
  it("only drops after the drive, and only drives once picked up", () => {
    expect(nextStopStatus("boarded", "drop")).toBeNull();
    expect(nextStopStatus("driving", "drop")).toBeNull();
    expect(nextStopStatus("en_route", "drive_start")).toBeNull();
    expect(nextStopStatus("driven", "drive_start")).toBeNull();
    expect(nextStopStatus("boarded", "drive_end")).toBeNull();
  });
  it("lets pending and en_route stops be skipped", () => {
    expect(nextStopStatus("pending", "skip")).toBe("skipped");
    expect(nextStopStatus("en_route", "skip")).toBe("skipped");
  });
  it("refuses everything else", () => {
    expect(nextStopStatus("pending", "scan")).toBeNull();
    expect(nextStopStatus("pending", "drop")).toBeNull();
    expect(nextStopStatus("boarded", "skip")).toBeNull();
    expect(nextStopStatus("done", "start")).toBeNull();
    expect(nextStopStatus("skipped", "scan")).toBeNull();
  });
});

describe("stopToActivate", () => {
  it("picks the first pending stop when the car is idle", () => {
    expect(stopToActivate([{ id: "a", stopStatus: "done" }, { id: "b", stopStatus: "pending" }, { id: "c", stopStatus: "pending" }])).toBe("b");
  });
  it("does nothing while a learner is being collected, but moves on once they are in the car", () => {
    expect(stopToActivate([{ id: "a", stopStatus: "en_route" }, { id: "b", stopStatus: "pending" }])).toBeNull();
    expect(stopToActivate([{ id: "a", stopStatus: "boarded" }, { id: "b", stopStatus: "pending" }])).toBe("b");
  });
  it("returns null when nothing is pending", () => {
    expect(stopToActivate([{ id: "a", stopStatus: "done" }, { id: "b", stopStatus: "skipped" }])).toBeNull();
  });
});

describe("one learner drives at a time", () => {
  const stops = [{ id: "a", stopStatus: "driven" as const }, { id: "b", stopStatus: "driving" as const }, { id: "c", stopStatus: "boarded" as const }];
  it("finds the learner at the wheel, ignoring the one asking", () => {
    expect(drivingStop(stops, "c")?.id).toBe("b");
    expect(drivingStop(stops, "b")).toBeNull();
    expect(drivingStop([{ id: "x", stopStatus: "pending" }])).toBeNull();
  });
  it("knows who is in the car and who is still open", () => {
    expect(stops.map((s) => isInCar(s.stopStatus))).toEqual([true, true, true]);
    expect(isInCar("en_route")).toBe(false);
    expect(isOpenStop("driven")).toBe(true);
    expect(isOpenStop("done")).toBe(false);
  });
});
