import { expect, test, vi } from "vitest";
import { getDb } from "@/db/client";
import { lessonNotes, users, courses, enrollments, lessons } from "@/db/schema";
import { eq } from "drizzle-orm";
import { driverCard, saveRatings } from "./actions";
import { grade } from "./model";

let sub = "";
let role = "instructor";
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/auth/session", () => ({
  getSession: async () => ({ sub, role }),
  requireRole: async (required: string) => {
    if (role !== required) throw Error("Forbidden");
    return { sub };
  },
}));

test("the assigned instructor can assess only completed lessons and preserve other notes", async () => {
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("PGLITE_DIR", "memory://");
  const db = await getDb();
  const [student, instructor, other] = await db.insert(users).values(
    (["student","instructor","instructor"] as const).map((role,i) =>
      ({role, name:role, email:i+"@example.test",passwordHash:"test"}))).returning();
  const [course] = await db.insert(courses).values({name:"Car", vehicleType:"car",priceInr:1,lessonCount:20,lessonMinutes:45}).returning();
  const [enrollment] = await db.insert(enrollments).values({courseId:course!.id,studentId:student!.id}).returning();
  const [lesson] = await db.insert(lessons).values({instructorId:instructor!.id,enrollmentId:enrollment!.id,startsAt:new Date(),durationMinutes:45}).returning();
  const id = lesson!.id;
  const ratings = { confidence: 5, decision_making: 2, independence: 1, consistency: 3, awareness: 4 };
  sub = instructor!.id;
  expect((await driverCard(id))?.editable).toBe(false);
  expect(await saveRatings(id, ratings)).toBe(false);
  await db.update(lessons).set({ status: "completed" }).where(eq(lessons.id, id));
  sub = other!.id;
  expect(await driverCard(id)).toBeNull();
  expect(await saveRatings(id, ratings)).toBe(false);
  sub = instructor!.id;
  await db.insert(lessonNotes).values({ lessonId: id, instructorId: sub, overall: 4, skills: { braking: 5 }, remarks: "Good" });
  expect((await driverCard(id))?.ratings).toBeNull();
  expect(await saveRatings(id, { ...ratings, confidence: 6 })).toBe(false);
  expect(await saveRatings(id, ratings)).toBe(true);
  expect((await db.select().from(lessonNotes))[0]).toMatchObject({ skills: { braking: 5 }, remarks: "Good", overall: 4 });
  sub = student!.id;
  role = "student";
  expect(await driverCard()).toMatchObject({ ratings, editable: false });
  expect((await driverCard(id))?.ratings).toEqual(ratings);
  await expect(saveRatings(id, ratings)).rejects.toThrow("Forbidden");
  expect([1,2,3,4,5].map(grade)).toEqual(["E","D","C","B","A"]);
  vi.unstubAllEnvs();
}, 60000);
