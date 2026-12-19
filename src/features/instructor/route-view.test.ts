import { describe, expect, it } from "vitest";
import { hoursMinutes, initials, mapsUrl, splitPath } from "./route-view";

const path: [number, number][] = [[0, 0], [1, 0], [2, 0], [3, 0]];

describe("splitPath", () => {
  it("splits at the vertex nearest the anchor and shares it", () => {
    const { behind, ahead } = splitPath(path, [1.9, 0.1]);
    expect(behind).toEqual([[0, 0], [1, 0], [2, 0]]);
    expect(ahead).toEqual([[2, 0], [3, 0]]);
  });
  it("keeps the whole line behind when there is no anchor", () => {
    expect(splitPath(path, null)).toEqual({ behind: path, ahead: [] });
  });
});

it("builds a directions link with latitude first", () => {
  expect(mapsUrl([76.2, 10.2])).toContain("destination=10.2,76.2");
});

it("formats durations", () => {
  expect(hoursMinutes(270)).toBe("4 h 30 m");
  expect(hoursMinutes(45)).toBe("45 m");
  expect(hoursMinutes(120)).toBe("2 h");
  expect(hoursMinutes(0)).toBe("0 m");
});

it("takes initials", () => {
  expect(initials("Ravi Menon")).toBe("RM");
  expect(initials("Ravi")).toBe("R");
  expect(initials("  ")).toBe("?");
});
