import { expect, test } from "vitest";
import { choices, localSlots, validDay, type Slot } from "./schedule";

const day = "2027-01-10";
const at = (time: string) => new Date(day + "T" + time + ":00+05:30").toISOString();
const lesson: Slot = {
  startsAt: at("09:00"), durationMinutes: 45,
  instructorName: "Dawn", instructorId: "d", vehicleId: "v",
};

test("dates must be real and use the school calendar", () => {
  expect(validDay("2027-02-29")).toBe(false);
  expect(validDay("2028-02-29")).toBe(true);
  expect(validDay("10/01/2027")).toBe(false);
});

test("school slots exclude the current start, past times, other dates and overlapping student bookings", () => {
  const slots = ["06:00", "09:00", "09:15", "09:30", "10:30", "11:00"]
    .map(time => ({ ...lesson, startsAt: at(time) }));
  slots.push({ ...lesson, startsAt: at("12:00"), durationMinutes: 30 },
    { ...lesson, startsAt: "2027-01-10T20:00:00.000Z" });
  const free = choices(slots, lesson, [{ startsAt: at("10:00"), durationMinutes: 30 }], day, Date.parse(at("07:00")));
  expect(free.map(s => s.startsAt)).toEqual([at("09:15"), at("10:30"), at("11:00")]);
});

test("prefer the first admin allocation when several instructors have the same time", () => {
  const first = { ...lesson, startsAt: at("12:00") };
  const second = { ...first, instructorId: "other" };
  expect(choices([first, second], lesson, [], day, 0)).toEqual([first]);
});

test("local slots fit the lesson before closing and recheck newly occupied times", () => {
  const free = localSlots(day, lesson, [], 0);
  expect(free[0]?.startsAt).toBe(at("06:00"));
  expect(free.at(-1)?.startsAt).toBe(at("19:15"));
  expect(localSlots(day, lesson, [free[0]!], 0)[0]?.startsAt).toBe(at("06:45"));
  expect(localSlots(day, lesson, [], Date.parse(at("19:30")))).toEqual([]);
});
