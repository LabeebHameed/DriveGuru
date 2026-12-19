import { describe, expect, it, vi } from "vitest";
import { createDirections } from "./directions";
import { DETOUR_FACTOR } from "./leg";
import { planRoute } from "./plan";

const A = { lat: 10.227, lng: 76.196 };
const B = { lat: 10.24, lng: 76.21 };
const C = { lat: 10.25, lng: 76.19 };

const okBody = (hops: number) => ({
  routes: [
    {
      legs: Array.from({ length: hops }, () => ({ distance: 2000, duration: 300 })),
      geometry: { coordinates: [[76.196, 10.227], [76.21, 10.24]] },
    },
  ],
});
const respond = (body: unknown, ok = true) => vi.fn().mockResolvedValue({ ok, json: async () => body });

describe("createDirections", () => {
  it("uses Mapbox when a token is set", async () => {
    const fetch = respond(okBody(1));
    const route = await createDirections({ fetch, mapboxToken: "tok" })([A, B]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]![0]).toContain("api.mapbox.com/directions/v5/mapbox/driving/76.196,10.227;76.21,10.24");
    expect(fetch.mock.calls[0]![0]).toContain("access_token=tok");
    expect(route).toEqual({ legs: [{ distanceKm: 2, durationMin: 5 }], path: [[76.196, 10.227], [76.21, 10.24]], estimated: false });
  });

  it("uses public OSRM without a token", async () => {
    const fetch = respond(okBody(2));
    const route = await createDirections({ fetch })([A, B, C]);
    expect(fetch.mock.calls[0]![0]).toContain("router.project-osrm.org/route/v1/driving/76.196,10.227;76.21,10.24;76.19,10.25");
    expect(route.legs).toHaveLength(2);
    expect(route.estimated).toBe(false);
  });

  it("falls back from Mapbox to OSRM", async () => {
    const fetch = vi.fn().mockResolvedValueOnce({ ok: false, json: async () => ({}) }).mockResolvedValueOnce({ ok: true, json: async () => okBody(1) });
    const route = await createDirections({ fetch, mapboxToken: () => "tok" })([A, B]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1]![0]).toContain("osrm");
    expect(route.estimated).toBe(false);
  });

  it("falls back to haversine x 1.4 at 25 km/h, flagged estimated, when every provider fails", async () => {
    const fetch = vi.fn().mockRejectedValue(new Error("offline"));
    const route = await createDirections({ fetch, mapboxToken: "tok" })([A, B]);
    expect(route.estimated).toBe(true);
    expect(route.legs[0]!.estimated).toBe(true);
    const straight = route.legs[0]!.distanceKm / DETOUR_FACTOR;
    expect(straight).toBeGreaterThan(1.5);
    expect(straight).toBeLessThan(2.5);
    expect(route.legs[0]!.durationMin).toBeCloseTo((route.legs[0]!.distanceKm / 25) * 60, 6);
    expect(route.path).toEqual([[A.lng, A.lat], [B.lng, B.lat]]);
  });

  it("rejects a malformed answer (wrong number of legs)", async () => {
    const fetch = respond(okBody(3));
    const route = await createDirections({ fetch })([A, B]);
    expect(route.estimated).toBe(true);
  });

  it("caches real answers by coordinates", async () => {
    const fetch = respond(okBody(1));
    const directions = createDirections({ fetch });
    await directions([A, B]);
    await directions([A, B]);
    expect(fetch).toHaveBeenCalledTimes(1);
    await directions([B, A]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("retries an estimated answer after its short cache expires", async () => {
    let t = 0;
    const fetch = vi.fn().mockRejectedValue(new Error("offline"));
    const directions = createDirections({ fetch, now: () => t, estimateTtlMs: 1000 });
    await directions([A, B]);
    await directions([A, B]);
    expect(fetch).toHaveBeenCalledTimes(1);
    t = 2000;
    await directions([A, B]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("needs two points to route", async () => {
    const fetch = vi.fn();
    expect(await createDirections({ fetch })([A])).toEqual({ legs: [], path: [[A.lng, A.lat]], estimated: false });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("planRoute", () => {
  const school = { lat: 10.227, lng: 76.196 };
  const leg = (n: number) => ({ distanceKm: n, durationMin: n * 3 });

  it("plans school -> pickups -> drops -> school with legs aligned to the stops", async () => {
    // Turn order: [B, no pin, C]. B is nearer the school than C, so pickups go B then C; the pin-less learner is last.
    const directions = vi
      .fn()
      .mockResolvedValueOnce({ legs: [leg(1), leg(2)], path: [[1, 1], [2, 2]], estimated: false }) // school -> B -> C
      .mockResolvedValueOnce({ legs: [leg(3), leg(4), leg(5)], path: [[3, 3], [4, 4]], estimated: true }); // C (last turn) -> C -> B -> school
    const plan = await planRoute([{ pickupLat: B.lat, pickupLng: B.lng }, { pickupLat: null, pickupLng: null }, { pickupLat: C.lat, pickupLng: C.lng }], directions);
    // C has the last turn, so the drops start from C's pickup point.
    expect(directions.mock.calls[0]![0]).toEqual([school, B, C]);
    expect(plan.pickupOrder).toEqual([0, 2, 1]);
    expect(plan.pickupLegs).toEqual([leg(1), null, leg(2)]);
    expect(plan.dropOrder).toEqual([2, 0, 1]);
    expect(directions.mock.calls[1]![0]).toEqual([C, C, B, school]);
    expect(plan.dropLegs).toEqual([leg(4), null, leg(3)]);
    expect(plan.returnLeg).toEqual(leg(5));
    expect(plan.path).toEqual([[1, 1], [2, 2], [3, 3], [4, 4]]);
    expect(plan.estimated).toBe(true); // either half being an estimate marks the plan
  });

  it("drops start from the last turn's pickup point", async () => {
    const directions = vi.fn().mockResolvedValue({ legs: [leg(1), leg(1), leg(1)], path: [], estimated: false });
    await planRoute([{ pickupLat: B.lat, pickupLng: B.lng }, { pickupLat: C.lat, pickupLng: C.lng }], directions);
    expect(directions.mock.calls[1]![0][0]).toEqual(C); // C's turn is last
  });

  it("does not call the network when no stop has a point", async () => {
    const directions = vi.fn();
    const plan = await planRoute([{ pickupLat: null, pickupLng: null }], directions);
    expect(plan).toMatchObject({ pickupLegs: [null], dropLegs: [null], returnLeg: null, path: [], estimated: false });
    expect(directions).not.toHaveBeenCalled();
  });
});
