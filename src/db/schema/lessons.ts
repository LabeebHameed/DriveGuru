import { boolean, integer, jsonb, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { enrollments } from "./courses";
import { users } from "./users";
import { vehicles } from "./vehicles";

export const lessonStatusEnum = pgEnum("lesson_status", ["scheduled", "completed", "cancelled", "no_show"]);
export const lessonKindEnum = pgEnum("lesson_kind", ["trial", "course", "extra", "refresher", "simulator", "theory", "test_day"]);

export const lessons = pgTable("lessons", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Null for trial lessons booked from an enquiry before enrolment. */
  enrollmentId: uuid("enrollment_id").references(() => enrollments.id),
  /** Set for trial lessons (enquiry not yet converted). */
  leadId: uuid("lead_id"),
  instructorId: uuid("instructor_id").notNull().references(() => users.id),
  vehicleId: uuid("vehicle_id").references(() => vehicles.id),
  kind: lessonKindEnum("kind").notNull().default("course"),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  durationMinutes: integer("duration_minutes").notNull(),
  status: lessonStatusEnum("status").notNull().default("scheduled"),
  pickupAddress: text("pickup_address"),
  /** Charged price for extra/refresher lessons (INR, before GST). */
  priceInr: integer("price_inr"),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  /** Cancelled less than 3 hours before start: still counts against the course. */
  lateCancel: boolean("late_cancel").notNull().default(false),
  reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Skill ratings 1-5, keyed by skill code (see src/server/domain/skills.ts). */
export type SkillRatings = Record<string, number>;

/** Written by the instructor on their phone after each lesson. */
export const lessonNotes = pgTable("lesson_notes", {
  id: uuid("id").primaryKey().defaultRandom(),
  lessonId: uuid("lesson_id").notNull().unique().references(() => lessons.id),
  instructorId: uuid("instructor_id").notNull().references(() => users.id),
  skills: jsonb("skills").$type<SkillRatings>().notNull().default({}),
  /** Overall 1-5. */
  overall: integer("overall").notNull(),
  remarks: text("remarks"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Road signs / traffic rules practice tests the learner takes on their phone. */
export const practiceTests = pgTable("practice_tests", {
  id: uuid("id").primaryKey().defaultRandom(),
  studentId: uuid("student_id").notNull().references(() => users.id),
  score: integer("score").notNull(),
  total: integer("total").notNull(),
  takenAt: timestamp("taken_at", { withTimezone: true }).notNull().defaultNow(),
});

/** A practice test the school has scheduled for a learner (taken on their phone). */
export const practiceTestBookings = pgTable("practice_test_bookings", {
  id: uuid("id").primaryKey().defaultRandom(),
  studentId: uuid("student_id").notNull().references(() => users.id),
  scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull(),
  /** Set when the learner submits a result (POST /api/practice-tests). */
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
