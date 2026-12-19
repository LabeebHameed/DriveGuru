import { expect, test } from "vitest";
import { nearPickup } from "./nearby";

test("GPS proximity uses longitude first and ignores inaccurate readings", () => {
  const fix = { longitude: 73.85, latitude: 18.52, accuracy: 15 };
  expect(nearPickup([73.852, 18.52], fix)).toBe(true);
  expect(nearPickup([73.85, 18.523], fix)).toBe(false);
  expect(nearPickup([73.85, 18.52], { ...fix, accuracy: 500 })).toBe(false);
});
