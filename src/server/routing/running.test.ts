import { describe, expect, it } from "vitest";
import { isRunning, notRunningReason, type RunnableVehicle } from "./running";

const v = (over: Partial<RunnableVehicle> = {}): RunnableVehicle => ({ status: "available", insuranceExpiresOn: null, pucExpiresOn: null, fitnessExpiresOn: null, ...over });

describe("isRunning", () => {
  it("is true for an available vehicle with papers in date (or no dates)", () => {
    expect(isRunning(v(), "2026-12-21")).toBe(true);
    expect(isRunning(v({ insuranceExpiresOn: "2026-12-21", pucExpiresOn: "2027-01-01", fitnessExpiresOn: "2030-01-01" }), "2026-12-21")).toBe(true);
  });

  it.each([
    ["breakdown", "broken down"],
    ["in_service", "in service"],
    ["retired", "retired"],
  ] as const)("is false when the status is %s", (status, reason) => {
    expect(isRunning(v({ status }), "2026-12-21")).toBe(false);
    expect(notRunningReason(v({ status }), "2026-12-21")).toBe(reason);
  });

  it("is false once insurance, PUC or fitness has expired on that date", () => {
    expect(notRunningReason(v({ insuranceExpiresOn: "2026-12-20" }), "2026-12-21")).toBe("Insurance expired");
    expect(notRunningReason(v({ pucExpiresOn: "2026-12-20" }), "2026-12-21")).toBe("PUC expired");
    expect(notRunningReason(v({ fitnessExpiresOn: "2026-12-20" }), "2026-12-21")).toBe("Fitness expired");
    // Expiring later is still fine today, but not on the day after.
    expect(isRunning(v({ insuranceExpiresOn: "2026-12-21" }), "2026-12-22")).toBe(false);
  });
});
