import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { lessons, enrollments, users, vehicles } from "@/db/schema";
import { requireRole } from "@/server/auth/session";
import { checkIns, type Pickup } from "./check-in";

async function assignment(lesson: string) {
  const { sub } = await requireRole("instructor");
  const db = await getDb();
  const [row] = await db.select({ student: enrollments.studentId, instructor: users.id, name: users.name })
    .from(lessons)
    .innerJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .innerJoin(users, eq(users.id, lessons.instructorId))
    .where(and(eq(lessons.id, lesson), eq(lessons.instructorId, sub),
      eq(lessons.status, "scheduled"), eq(enrollments.status, "active")));
  return row;
}

export async function sendPickup(lesson: string, vehicle: string, label: string, route: Pickup["route"], arrived: boolean) {
  const row = await assignment(lesson);
  if (!row || !label.trim() || (route.length < 2 && !(arrived && !route.length)) || route.length > 2000 ||
    route.some(([x,y]) => !Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x)>180 || Math.abs(y)>90)) return false;
  const db = await getDb();
  const [car] = await db.select().from(vehicles)
    .where(and(eq(vehicles.id, vehicle), eq(vehicles.instructor,row.instructor), eq(vehicles.status, "available")));
  if (!car) return false;
  const pickup = { vehicleId: car.id, label, route, model: car.name, registration: car.regNumber };
  return checkIns.send({ ...row, lesson, pickup }, arrived);
}
