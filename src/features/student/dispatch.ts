import "server-only";
import { and, eq, gte, lt, isNull, or } from "drizzle-orm";
import { getDb } from "@/db/client";
import { lessons, enrollments, users, vehicles, courses, pickups } from "@/db/schema";
import { requireRole } from "@/server/auth/session";
import { checkIns } from "./check-in";
import { schoolBounds } from "./report";

export async function sendPickup(lesson: string, vehicle: string, arrived: boolean) {
  const { sub } = await requireRole("instructor");
  const { start, end } = schoolBounds();
  const db = await getDb();
  const [row] = await db.select({
    student: enrollments.studentId, name: users.name, assigned: vehicles.assigned,
    model: vehicles.name, registration: vehicles.regNumber,
  }).from(lessons)
    .innerJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .innerJoin(courses, eq(courses.id, enrollments.courseId))
    .innerJoin(users, eq(users.id, lessons.instructorId))
    .innerJoin(vehicles, eq(vehicles.instructor, users.id))
    .leftJoin(pickups, eq(pickups.student, enrollments.studentId))
    .where(and(eq(lessons.id, lesson), eq(lessons.instructorId, sub),
      eq(lessons.status, "scheduled"), eq(enrollments.status, "active"),
      gte(lessons.startsAt, start), lt(lessons.startsAt, end), isNull(pickups.lesson),
      or(isNull(lessons.vehicleId), eq(lessons.vehicleId, vehicle)),
      eq(vehicles.id, vehicle), eq(vehicles.type, courses.vehicleType), eq(vehicles.status, "available")));
  if (!row?.assigned) return false;
  return checkIns.send({
    lesson, student: row.student, name: row.name, instructor: sub,
    pickup: { vehicleId: vehicle, assigned: row.assigned.toISOString(), label: arrived ? "Instructor has arrived" : "Vehicle nearby",
      route: [], model: row.model, registration: row.registration },
  }, arrived);
}
