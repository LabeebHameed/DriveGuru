import { expect, it } from "vitest";
import { homeStatus } from "./home-status";

const base = { arrived: false, live: null, hasStops: true };

it("follows the ride from confirmation to drop-off", () => {
  const ride = { confirmed: null, driving: null, finished: null };
  const at = new Date();
  expect(homeStatus({ ...base, ride }).pill).toBe("Awaiting instructor confirmation");
  expect(homeStatus({ ...base, ride: { ...ride, confirmed: at } }).chip).toBe("On board");
  expect(homeStatus({ ...base, ride: { ...ride, confirmed: at, driving: at } }).chip).toBe("Driving");
  expect(homeStatus({ ...base, ride: { confirmed: at, driving: null, finished: at } }).chip).toBe("Completed");
});

it("names the car while it is on the way, and before it leaves", () => {
  expect(homeStatus({ ...base, live: { carName: "Car 7", hasPosition: true } }).pill).toBe("Car 7 is on the way");
  expect(homeStatus({ ...base, live: { carName: "Car 7", hasPosition: false } }).chip).toBe("Scheduled");
});

it("asks for stops when the learner has none", () => {
  expect(homeStatus({ ...base, hasStops: false }).pill).toBe("Set your pickup and drop-off");
  expect(homeStatus({ ...base, arrived: true }).chip).toBe("Arrived");
});
