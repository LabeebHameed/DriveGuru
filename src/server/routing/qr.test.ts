import { describe, expect, it } from "vitest";
import { newQrSecret, signVehicleQr, vehicleQrPath, verifyVehicleQr } from "./qr";

const SECRET = "session-secret";

describe("vehicle QR", () => {
  it("signs to 16 url-safe characters, deterministically", () => {
    const sig = signVehicleQr("veh-1", "abc", SECRET);
    expect(sig).toMatch(/^[A-Za-z0-9_-]{16}$/);
    expect(signVehicleQr("veh-1", "abc", SECRET)).toBe(sig);
  });

  it("verifies its own signature", () => {
    expect(verifyVehicleQr("veh-1", "abc", signVehicleQr("veh-1", "abc", SECRET), SECRET)).toBe(true);
  });

  it("rejects a tampered, truncated, empty or wrong-vehicle signature", () => {
    const sig = signVehicleQr("veh-1", "abc", SECRET);
    expect(verifyVehicleQr("veh-1", "abc", `${sig.slice(0, 15)}x`, SECRET)).toBe(false);
    expect(verifyVehicleQr("veh-1", "abc", sig.slice(0, 8), SECRET)).toBe(false);
    expect(verifyVehicleQr("veh-1", "abc", "", SECRET)).toBe(false);
    expect(verifyVehicleQr("veh-2", "abc", sig, SECRET)).toBe(false);
    expect(verifyVehicleQr("veh-1", "abc", sig, "other-secret")).toBe(false);
  });

  it("rotating the qr secret kills old stickers", () => {
    const old = signVehicleQr("veh-1", "old-secret", SECRET);
    expect(verifyVehicleQr("veh-1", "new-secret", old, SECRET)).toBe(false);
  });

  it("makes 32 random bytes of hex and the scan path", () => {
    expect(newQrSecret()).toMatch(/^[0-9a-f]{64}$/);
    expect(newQrSecret()).not.toBe(newQrSecret());
    expect(vehicleQrPath("v", "sig")).toBe("/scan/v/v?s=sig");
  });
});
