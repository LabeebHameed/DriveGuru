import { describe, expect, it } from "vitest";
import { dropOrder, nearestNeighbour, pickupOrder, turnsEndPoint } from "./order";

const school = { lat: 10.227, lng: 76.196 };
const stop = (lat: number | null, lng: number | null) => ({ pickupLat: lat, pickupLng: lng });

describe("nearestNeighbour", () => {
  it("always goes to the closest unvisited point", () => {
    // a line east of the school: 3 km, 1 km, 2 km
    const pts = [{ lat: 10.227, lng: 76.223 }, { lat: 10.227, lng: 76.205 }, { lat: 10.227, lng: 76.214 }];
    expect(nearestNeighbour(school, pts)).toEqual([1, 2, 0]);
  });
  it("puts points without a pin last, in their original order", () => {
    expect(nearestNeighbour(school, [null, { lat: 10.23, lng: 76.2 }, null])).toEqual([1, 0, 2]);
  });
  it("handles nothing and a single point", () => {
    expect(nearestNeighbour(school, [])).toEqual([]);
    expect(nearestNeighbour(school, [{ lat: 10.3, lng: 76.2 }])).toEqual([0]);
  });
});

describe("pickup and drop order", () => {
  // Turn order a, b, c. a is far east, b near the school, c north.
  const stops = [stop(10.227, 76.24), stop(10.228, 76.2), stop(10.26, 76.196)];

  it("picks up nearest-neighbour from the school", () => {
    expect(pickupOrder(stops)).toEqual([1, 2, 0]);
  });

  it("drops nearest-neighbour from the last turn's pickup point (c), not from the school", () => {
    expect(turnsEndPoint(stops)).toEqual({ lat: 10.26, lng: 76.196 });
    expect(dropOrder(stops)).toEqual([2, 1, 0]); // c's own home first, then b (closer than a)
  });

  it("starts the drops from the school when the last turn has no pin", () => {
    const noPin = [stop(10.227, 76.24), stop(10.228, 76.2), stop(null, null)];
    expect(turnsEndPoint(noPin)).toEqual(school);
    expect(dropOrder(noPin)).toEqual([1, 0, 2]);
  });
});
