import { integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./users";

export const vehicleTypeEnum = pgEnum("vehicle_type", ["two_wheeler", "car"]);
export const enrollmentStatusEnum = pgEnum("enrollment_status", ["active", "completed", "cancelled"]);

export const courses = pgTable("courses", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  vehicleType: vehicleTypeEnum("vehicle_type").notNull(),
  priceInr: integer("price_inr").notNull(),
  /** Null for pay-per-lesson courses (Refresher). */
  lessonCount: integer("lesson_count"),
  lessonMinutes: integer("lesson_minutes").notNull(),
});

export const enrollments = pgTable("enrollments", {
  id: uuid("id").primaryKey().defaultRandom(),
  studentId: uuid("student_id").notNull().references(() => users.id),
  courseId: uuid("course_id").notNull().references(() => courses.id),
  status: enrollmentStatusEnum("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
