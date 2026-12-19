import { describe, expect, it } from "vitest";
import { cutAt, splitPath, type Point } from "./split-path";

// Two equal legs along the equator: (0,0) -> (0.01,0) -> (0.02,0).
const path: Point[] = [[0, 0], [0.01, 0], [0.02, 0]];

describe("splitPath", () => {
  it("puts everything ahead without a fix", () => {
    expect(splitPath(path, null)).toEqual({ behind: [], ahead: path, fraction: 0 });
  });

  it("splits at the car and reports how far along it is", () => {
    const { behind, ahead, fraction } = splitPath(path, { lat: 0, lng: 0.005 });
    expect(behind).toEqual([[0, 0], [0.005, 0]]);
    expect(ahead).toEqual([[0.005, 0], [0.01, 0], [0.02, 0]]);
    expect(fraction).toBeCloseTo(0.25, 2);
  });

  it("snaps a car beside the road onto it", () => {
    const { behind, fraction } = splitPath(path, { lat: 0.001, lng: 0.015 });
    expect(behind.at(-1)![0]).toBeCloseTo(0.015, 6);
    expect(behind.at(-1)![1]).toBeCloseTo(0, 6);
    expect(fraction).toBeCloseTo(0.75, 2);
  });

  it("clamps a car before the start or past the end", () => {
    expect(splitPath(path, { lat: 0, lng: -0.01 }).fraction).toBe(0);
    expect(splitPath(path, { lat: 0, lng: 0.05 }).fraction).toBe(1);
  });

  it("copes with a path too short to split", () => {
    expect(splitPath([[1, 1]], { lat: 1, lng: 1 }).behind).toEqual([]);
  });
});

describe("cutAt", () => {
  it("keeps the path up to the nearest point", () => {
    expect(cutAt(path, { lat: 0, lng: 0.015 })).toEqual([[0, 0], [0.01, 0], [0.015, 0]]);
  });

  it("leaves a degenerate path alone", () => {
    expect(cutAt([[0, 0]], { lat: 0, lng: 1 })).toEqual([[0, 0]]);
  });
});
