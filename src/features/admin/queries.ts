import "server-only";
import { and, count, eq, gte, lt } from "drizzle-orm";
import { getDb } from "@/db/client";
import { lessons, users, vehicles } from "@/db/schema";

/** Headline numbers for the admin dashboard. */
export async function getAdminStats() {
  const db = await getDb();
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  const countRole = async (role: "student" | "instructor") =>
    (await db.select({ n: count() }).from(users).where(eq(users.role, role)))[0]?.n ?? 0;
  const [lessonsToday] = await db
    .select({ n: count() })
    .from(lessons)
    .where(and(gte(lessons.startsAt, start), lt(lessons.startsAt, end)));
  const [vehicleCount] = await db.select({ n: count() }).from(vehicles);

  return {
    students: await countRole("student"),
    instructors: await countRole("instructor"),
    lessonsToday: lessonsToday?.n ?? 0,
    vehicles: vehicleCount?.n ?? 0,
  };
}
