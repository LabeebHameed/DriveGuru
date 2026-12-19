import { expect, test, vi } from "vitest";
import { getDb } from "@/db/client";
import { users, courses, enrollments, lessons } from "@/db/schema";
import { getTodaysLessons } from "@/features/instructor/queries";
import { getStudentDashboard } from "@/features/student/queries";
import { saveStops } from "@/app/student/home/save-stops";

let sub = "";
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/auth/session", () => ({ requireRole: async () => ({ sub }) }));

test("lesson stops are shared only with the booked student and instructor", async () => {
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("PGLITE_DIR", "memory://");
  const db = await getDb();
  const [student, instructor, other] = await db.insert(users).values(
    (["student","instructor","instructor"] as const).map((role,i) =>
      ({role, name:role, email:i+"@example.test",passwordHash:"test"}))).returning();
  const [course] = await db.insert(courses).values({name:"Car", vehicleType:"car",priceInr:1,lessonCount:20,lessonMinutes:45}).returning();
  const [enrollment] = await db.insert(enrollments).values({courseId:course!.id,studentId:student!.id}).returning();
  const [lesson] = await db.insert(lessons).values({instructorId:instructor!.id,enrollmentId:enrollment!.id,startsAt:new Date(),durationMinutes:45}).returning();
  const stops = {label:"Main gate",pickup:[73.85,18.52],drop:[73.86,18.54]};
  sub = other!.id;
  expect(await saveStops(lesson!.id,stops)).toBeTruthy();
  sub = student!.id;
  expect(await saveStops(lesson!.id,{...stops,drop:[1000,0]})).toBeTruthy();
  expect(await saveStops(lesson!.id,stops)).toBe("");
  expect((await getStudentDashboard(sub))?.next?.stops).toEqual(stops);
  expect((await getTodaysLessons(instructor!.id))[0]?.stops).toEqual(stops);
  expect(await getTodaysLessons(other!.id)).toHaveLength(0);
  vi.unstubAllEnvs();
},60000);
