import { describe, expect, it } from "vitest";
import { circlePolygon } from "./circle";
import { haversineKm } from "./haversine";
import { SCHOOL } from "./school";
import { isInServiceArea, serviceAreaError } from "./service-area";

describe("haversineKm", () => {
  it("is zero for the same point", () => {
    expect(haversineKm(SCHOOL, SCHOOL)).toBe(0);
  });
  it("matches a known distance (Kodungallur to Irinjalakuda is about 13 km)", () => {
    const d = haversineKm(SCHOOL, { lat: 10.3407, lng: 76.2146 });
    expect(d).toBeGreaterThan(12);
    expect(d).toBeLessThan(14);
  });
  it("is symmetric", () => {
    const a = { lat: 10.1, lng: 76.1 };
    const b = { lat: 10.3, lng: 76.3 };
    expect(haversineKm(a, b)).toBeCloseTo(haversineKm(b, a), 10);
  });
});

describe("isInServiceArea", () => {
  it("accepts the school itself and a point 5 km out", () => {
    expect(isInServiceArea(SCHOOL)).toEqual({ ok: true, distanceKm: 0 });
    expect(isInServiceArea({ lat: SCHOOL.lat + 0.045, lng: SCHOOL.lng }).ok).toBe(true);
  });
  it("refuses a point 16 km out (Chalakudy)", () => {
    const r = isInServiceArea({ lat: 10.3074, lng: 76.3317 });
    expect(r.ok).toBe(false);
    expect(r.distanceKm).toBeGreaterThan(10);
  });
  it("draws the line at the radius", () => {
    // 0.0899 deg of latitude is about 10 km.
    expect(isInServiceArea({ lat: SCHOOL.lat + 0.0897, lng: SCHOOL.lng }).ok).toBe(true);
    expect(isInServiceArea({ lat: SCHOOL.lat + 0.0902, lng: SCHOOL.lng }).ok).toBe(false);
  });
});

describe("serviceAreaError", () => {
  const far = { lat: 10.3074, lng: 76.3317 };
  it("refuses outside points unless overridden", () => {
    expect(serviceAreaError(far, false)).toMatch(/outside the 10 km service area/);
    expect(serviceAreaError(far, true)).toBeNull();
  });
  it("allows a missing point and inside points", () => {
    expect(serviceAreaError(null, false)).toBeNull();
    expect(serviceAreaError(SCHOOL, false)).toBeNull();
  });
});

describe("circlePolygon", () => {
  it("draws a closed ring whose points are all about radiusKm from the centre", () => {
    const ring = circlePolygon(SCHOOL, SCHOOL.radiusKm);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    for (const [lng, lat] of ring) expect(haversineKm(SCHOOL, { lat, lng })).toBeCloseTo(SCHOOL.radiusKm, 1);
  });
});
