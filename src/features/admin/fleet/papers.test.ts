import { describe, expect, it } from "vitest";
import { costPerKm, dueItems, paperStatus, rankBreakdowns } from "./papers";

describe("paper status", () => {
  it("flags expired, due within 14 days, ok and missing", () => {
    expect(paperStatus("2026-12-18", "2026-12-19")).toBe("expired");
    expect(paperStatus("2026-12-19", "2026-12-19")).toBe("due");
    expect(paperStatus("2027-01-02", "2026-12-19")).toBe("due");
    expect(paperStatus("2027-01-03", "2026-12-19")).toBe("ok");
    expect(paperStatus(null, "2026-12-19")).toBe("none");
  });
  it("lists due items most urgent first", () => {
    const v = { id: "a", name: "Car 7", insuranceExpiresOn: "2027-01-01", pucExpiresOn: "2026-12-01", fitnessExpiresOn: null, nextServiceDueOn: "2027-06-01" };
    const items = dueItems([v], "2026-12-19");
    expect(items.map((i) => i.label)).toEqual(["PUC", "Insurance"]);
    expect(items[0]!.status).toBe("expired");
    expect(dueItems([v], "2026-12-19", 7).map((i) => i.label)).toEqual(["PUC"]);
  });
});

describe("breakdown ranking and cost per km", () => {
  it("ranks by count then cost", () => {
    const r = rankBreakdowns([
      { vehicleId: "a", repairCostInr: 500 },
      { vehicleId: "b", repairCostInr: 9000 },
      { vehicleId: "a", repairCostInr: null },
      { vehicleId: "c", repairCostInr: 100 },
    ]);
    expect(r.map((x) => x.vehicleId)).toEqual(["a", "b", "c"]);
    expect(r[0]).toEqual({ vehicleId: "a", count: 2, repairCostInr: 500 });
  });
  it("computes cost per km only with a usable odometer range", () => {
    expect(costPerKm([{ odometerKm: 1000, costInr: 500 }, { odometerKm: 1100, costInr: 500 }])).toBe(10);
    expect(costPerKm([{ odometerKm: 1000, costInr: 500 }])).toBeNull();
    expect(costPerKm([{ odometerKm: null, costInr: 500 }, { odometerKm: 1000, costInr: 5 }])).toBeNull();
  });
});
