import nextEnv from "@next/env";
import { hashPassword } from "@/server/auth/password";
import { getDb } from "./client";
import { courses, enrollments, lessons, users, vehicles } from "./schema";

nextEnv.loadEnvConfig(process.cwd());

// Dev-only password shared by every seeded user.
const SEED_PASSWORD = "driveguru";

/** A date `days` from today at hh:mm local time. */
function at(days: number, hour: number, minute = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d;
}

const db = await getDb();

// Re-runnable: clear in FK order, then insert.
await db.delete(lessons);
await db.delete(enrollments);
await db.delete(vehicles);
await db.delete(courses);
await db.delete(users);

const passwordHash = await hashPassword(SEED_PASSWORD);
const [, dawn, sam, yasin, priya] = await db
  .insert(users)
  .values([
    { name: "Admin", email: "admin@driveguru.test", role: "admin", passwordHash },
    { name: "Dawn", email: "dawn.instructor@driveguru.test", role: "instructor", passwordHash },
    { name: "Sam", email: "sam.instructor@driveguru.test", role: "instructor", passwordHash },
    { name: "Yasin", email: "yasin.student@driveguru.test", role: "student", passwordHash },
    { name: "Priya", email: "priya.student@driveguru.test", role: "student", passwordHash },
  ])
  .returning();

const [twoWheeler, carLearner] = await db
  .insert(courses)
  .values([
    { name: "Two-Wheeler", vehicleType: "two_wheeler", priceInr: 3500, lessonCount: 10, lessonMinutes: 30 },
    { name: "Car Learner", vehicleType: "car", priceInr: 7500, lessonCount: 20, lessonMinutes: 45 },
    { name: "Car + Licence", vehicleType: "car", priceInr: 10500, lessonCount: 20, lessonMinutes: 45 },
    { name: "Refresher", vehicleType: "car", priceInr: 700, lessonCount: null, lessonMinutes: 60 },
  ])
  .returning();

await db.insert(vehicles).values([
  { name: "Activa 125", type: "two_wheeler", regNumber: "KA01AB1234" },
  { name: "Maruti Swift", type: "car", capacity: 4, regNumber: "KA01CD5678" },
  { name: "Hyundai i10", type: "car", capacity: 4, regNumber: "KA01EF9012" },
]);

const [yasinEnrollment, priyaEnrollment] = await db
  .insert(enrollments)
  .values([
    { studentId: yasin!.id, courseId: carLearner!.id },
    { studentId: priya!.id, courseId: twoWheeler!.id },
  ])
  .returning();

const lesson = (
  enrollmentId: string,
  instructorId: string,
  startsAt: Date,
  durationMinutes: number,
  status: "scheduled" | "completed",
) => ({ enrollmentId, instructorId, startsAt, durationMinutes, status });

await db.insert(lessons).values([
  // Yasin, Car Learner with Dawn: 5 done, 4 coming up.
  ...[-8, -6, -4, -2].map((d) => lesson(yasinEnrollment!.id, dawn!.id, at(d, 10), 45, "completed")),
  lesson(yasinEnrollment!.id, dawn!.id, at(0, 9), 45, "completed"),
  lesson(yasinEnrollment!.id, dawn!.id, at(0, 17), 45, "scheduled"),
  ...[2, 4, 6].map((d) => lesson(yasinEnrollment!.id, dawn!.id, at(d, 10), 45, "scheduled")),
  // Priya, Two-Wheeler with Sam: 2 done, 3 coming up.
  ...[-5, -3].map((d) => lesson(priyaEnrollment!.id, sam!.id, at(d, 8, 30), 30, "completed")),
  lesson(priyaEnrollment!.id, sam!.id, at(0, 18, 30), 30, "scheduled"),
  ...[1, 3].map((d) => lesson(priyaEnrollment!.id, sam!.id, at(d, 8, 30), 30, "scheduled")),
]);

console.log(`seeded (login password for every user: ${SEED_PASSWORD})`);
process.exit(0);
