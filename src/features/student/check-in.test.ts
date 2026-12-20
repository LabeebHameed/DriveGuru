import { beforeAll, beforeEach, expect, test, vi } from "vitest";
import { getDb } from "@/db/client";
import { lessons, pickupPrompts, users } from "@/db/schema";
import { checkIns as store } from "./check-in";
import { dailyStats, schoolBounds } from "./report";

const input = {
  student: "", instructor: "", lesson: "", name: "Dawn",
  pickup: { vehicleId: "car", assigned: "first", label: "Gate", route: [], model: "Swift", registration: "123" },
};

beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("PGLITE_DIR", "memory://");
  const db = await getDb();
  const [instructor, student] = await db.insert(users).values([
    { role: "instructor", email: "dawn@example.test", name: "Dawn", passwordHash: "test" },
    { role: "student", email: "learner@example.test", name: "Learner", passwordHash: "test" },
  ]).returning();
  const [lesson] = await db.insert(lessons).values({
    instructorId: instructor!.id, startsAt: new Date(), durationMinutes: 45,
  }).returning();
  Object.assign(input, { instructor: instructor!.id, student: student!.id, lesson: lesson!.id });
  return () => { vi.unstubAllEnvs(); };
}, 30000);

beforeEach(async () => {
  await (await getDb()).delete(pickupPrompts);
});

test("only the addressed learner can respond and a decline allows a new invitation", async () => {
  const s = input.student;
  await store.send(input, true);
  const first = (await store.current(s))!;
  expect(await store.answer(input.instructor, first.id, true)).toBeUndefined();
  expect((await store.answer(s, first.id, false))?.phase).toBe("declined");
  expect(await store.answer(s, first.id, true)).toBeUndefined();
  expect(await store.send(input, true)).toBe(true);
  const second = (await store.current(s))!;
  expect(second.id).not.toEqual(first.id);
  expect((await store.answer(s, second.id, true))?.phase).toBe("ready");
  await store.clear(s, first.id);
  expect(await store.send(input, true)).toBe(false);
  expect((await store.current(s))?.phase).toBe("ready");
});

test("reassignment invalidates the old invitation and expired ones can be replaced", async () => {
  const s = input.student;
  await store.send(input, true);
  const first = (await store.current(s))!;
  const next = { ...input, pickup: { ...input.pickup, assigned: "second" } };
  expect(await store.send(next, true)).toBe(true);
  expect(await store.answer(s, first.id, true)).toBeUndefined();
  const second = (await store.current(s))!;
  await (await getDb()).update(pickupPrompts).set({ expires: new Date(0) });
  expect(await store.current(s)).toBeUndefined();
  expect(await store.answer(s, second.id, true)).toBeUndefined();
  expect(await store.send(next, true)).toBe(true);
});

test("a nearby alert cannot open a scanner or overwrite an arrival", async () => {
  expect(await store.send(input, false)).toBe(true);
  const nearby = (await store.current(input.student))!;
  expect(nearby.phase).toBe("waiting");
  expect(await store.answer(input.student, nearby.id, true)).toBeUndefined();
  expect(await store.send(input, false)).toBe(false);
  expect(await store.send(input, true)).toBe(true);
  expect(await store.send(input, false)).toBe(false);
  expect((await store.current(input.student))?.phase).toBe("prompt");
  expect(await store.answer(input.student, nearby.id, true)).toBeUndefined();
});

test("two simultaneous sends produce one invitation and only one answer wins", async () => {
  const sent = await Promise.all([store.send(input, true), store.send(input, true)]);
  expect(sent.filter(Boolean)).toHaveLength(1);
  const { id } = (await store.current(input.student))!;
  const answers = await Promise.all([true, false].map(yes => store.answer(input.student, id, yes)));
  expect(answers.filter(Boolean)).toHaveLength(1);
});

test("instructors and students use Pune midnight even on a UTC server", () => {
  expect(schoolBounds(new Date("2026-05-10T19:00Z")).start.toISOString()).toBe("2026-05-10T18:30:00.000Z");
});

test("daily totals use Pune dates and completed durations", () => {
  const row = { startsAt: new Date("2026-05-10T19:00Z"), durationMinutes: 45, status: "completed" };
  expect(dailyStats([row, { ...row, status: "scheduled" }], "2026-05-11")).toEqual({ count: 1, minutes: 45 });
});
