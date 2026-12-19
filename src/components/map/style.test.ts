import { describe, expect, it } from "vitest";
import { mapStyle } from "./style";

describe("mapStyle", () => {
  it("falls back to OpenFreeMap without a token", () => {
    expect(mapStyle("")).toBe("https://tiles.openfreemap.org/styles/liberty");
    expect(mapStyle(undefined)).toBe("https://tiles.openfreemap.org/styles/liberty");
  });
  it("uses Mapbox Streets when a token is set", () => {
    const style = mapStyle("pk.test");
    expect(typeof style).toBe("object");
    expect(JSON.stringify(style)).toContain("mapbox/streets-v12");
    expect(JSON.stringify(style)).toContain("access_token=pk.test");
  });
});
