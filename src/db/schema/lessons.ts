import { boolean, doublePrecision, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uuid, type AnyPgColumn } from "drizzle-orm/pg-core";
import { enrollments } from "./courses";
import { users } from "./users";
import { vehicles } from "./vehicles";

export const lessonStatusEnum = pgEnum("lesson_status", ["scheduled", "completed", "cancelled", "no_show"]);
export const lessonKindEnum = pgEnum("lesson_kind", ["trial", "course", "extra", "refresher", "simulator", "theory", "test_day"]);

/** Where a lesson is on today's route: pending -> en_route -> boarded (picked up) -> driving -> driven -> done (dropped), or skipped. */
export const stopStatusEnum = pgEnum("stop_status", ["pending", "en_route", "boarded", "driving", "driven", "done", "skipped"]);

export const routeStatusEnum = pgEnum("route_status", ["planned", "active", "finished", "cancelled"]);
export const routeShiftEnum = pgEnum("route_shift", ["morning", "evening"]);

/**
 * A car's run for one shift of one day: the drive turns (lessons) of its learners, in one car. The route belongs to the car;
 * the instructor who scans the car's QR takes it over (`plannedInstructorId` is only a suggestion).
 */
export const routes = pgTable(
  "routes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** YYYY-MM-DD, local. */
    date: text("date").notNull(),
    shift: routeShiftEnum("shift").notNull(),
    vehicleId: uuid("vehicle_id").notNull().references(() => vehicles.id),
    plannedInstructorId: uuid("planned_instructor_id").references(() => users.id),
    status: routeStatusEnum("status").notNull().default("planned"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("routes_vehicle_date_shift_uq").on(t.vehicleId, t.date, t.shift)],
);

export const lessons = pgTable("lessons", {
  drivenKm: doublePrecision("driven_km"),
  id: uuid("id").primaryKey().defaultRandom(),
  /** Null for trial lessons booked from an enquiry before enrolment. */
  enrollmentId: uuid("enrollment_id").references(() => enrollments.id),
  /** Set for trial lessons (enquiry not yet converted). */
  leadId: uuid("lead_id"),
  instructorId: uuid("instructor_id").notNull().references(() => users.id),
  vehicleId: uuid("vehicle_id").references(() => vehicles.id),
  kind: lessonKindEnum("kind").notNull().default("course"),
  /** The student/instructor apps' own pickup and drop pins for this lesson (see `pickups`). Routes use `pickupLat/Lng` instead. */
  stops: jsonb("stops").$type<{label:string; pickup:[number,number]; drop:[number,number]}>(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  durationMinutes: integer("duration_minutes").notNull(),
  status: lessonStatusEnum("status").notNull().default("scheduled"),
  pickupAddress: text("pickup_address"),
  /** Copied from the enrollment (or lead) when booked. */
  pickupLat: doublePrecision("pickup_lat"),
  pickupLng: doublePrecision("pickup_lng"),
  /** The route (car + date + shift) this drive turn is on; null for lessons that are not on a route. */
  routeId: uuid("route_id").references((): AnyPgColumn => routes.id),
  /** The route this lesson was moved off when its car stopped running (shows under "Moved" / "Needs a new slot"). */
  movedFromRouteId: uuid("moved_from_route_id").references((): AnyPgColumn => routes.id),
  /** No car could take this lesson after a re-plan: it needs a new slot. */
  needsRebooking: boolean("needs_rebooking").notNull().default(false),
  /** Admin override of the stop order on a route (null = order by start time). */
  routeOrder: integer("route_order"),
  stopStatus: stopStatusEnum("stop_status").notNull().default("pending"),
  boardedAt: timestamp("boarded_at", { withTimezone: true }),
  /** The learner's turn at the wheel: actual drive minutes = end - start. */
  driveStartedAt: timestamp("drive_started_at", { withTimezone: true }),
  driveEndedAt: timestamp("drive_ended_at", { withTimezone: true }),
  droppedAt: timestamp("dropped_at", { withTimezone: true }),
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

/** The student/instructor apps' pickup flow for a lesson (confirm -> driving -> finished). Parallel to `routes` + `stopStatus`. */
export const pickups = pgTable("pickups", {
  lesson: uuid("lesson").primaryKey().references(() => lessons.id, { onDelete: "cascade" }),
  vehicle: uuid("vehicle").notNull().references(() => vehicles.id, { onDelete: "cascade" }),
  student: uuid("student").notNull().references(() => users.id).unique(),
  confirmed: timestamp("confirmed", { withTimezone: true }),
  driving: timestamp("driving", { withTimezone: true }),
  finished: timestamp("finished", { withTimezone: true }),
});

/** One expiring nearby or arrival invitation per learner, shared across app instances. */
export const pickupPrompts = pgTable("pickup_prompts", {
  student: uuid("student").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  id: uuid("id").notNull().defaultRandom(),
  lesson: uuid("lesson").notNull().references(() => lessons.id, { onDelete: "cascade" }),
  instructor: uuid("instructor").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  pickup: jsonb("pickup").$type<import("@/features/student/check-in").Pickup>().notNull(),
  phase: text("phase", { enum: ["waiting", "prompt", "declined", "ready"] }).notNull(),
  expires: timestamp("expires", { withTimezone: true }).notNull(),
});
