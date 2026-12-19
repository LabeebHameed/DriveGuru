import { jsonb, integer, pgEnum, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";
import { enrollments } from "./courses";
import { users } from "./users";

export const lessonStatusEnum = pgEnum("lesson_status", ["scheduled", "completed", "cancelled", "no_show"]);

export const lessons = pgTable("lessons", {
  id: uuid("id").primaryKey().defaultRandom(),
  enrollmentId: uuid("enrollment_id").notNull().references(() => enrollments.id),
  instructorId: uuid("instructor_id").notNull().references(() => users.id),
  stops: jsonb("stops").$type<{label:string; pickup:[number,number]; drop:[number,number]}>(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  durationMinutes: integer("duration_minutes").notNull(),
  status: lessonStatusEnum("status").notNull().default("scheduled"),
});
