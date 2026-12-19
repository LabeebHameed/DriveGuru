import { boolean, doublePrecision, integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const roleEnum = pgEnum("role", ["admin", "instructor", "student"]);
export const genderEnum = pgEnum("gender", ["female", "male", "other"]);
/** Instructor shifts: morning 06:00-13:00, evening 13:00-20:00, both = full day. */
export const shiftEnum = pgEnum("shift", ["morning", "evening", "both"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull(),
  phone: text("phone"),
  gender: genderEnum("gender"),
  address: text("address"),
  /** Learner's home point (map pin), when known. */
  homeLat: doublePrecision("home_lat"),
  homeLng: doublePrecision("home_lng"),
  dateOfBirth: text("date_of_birth"),
  /** Instructors only. */
  shift: shiftEnum("shift"),
  /** Instructors only: pay per hour taught, in INR. */
  hourlyRateInr: integer("hourly_rate_inr"),
  /** Students only: the parent or guardian who pays and can follow progress. */
  guardianName: text("guardian_name"),
  guardianPhone: text("guardian_phone"),
  guardianEmail: text("guardian_email"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Instructor leave or sick days (inclusive date range, YYYY-MM-DD). */
export const instructorLeave = pgTable("instructor_leave", {
  id: uuid("id").primaryKey().defaultRandom(),
  instructorId: uuid("instructor_id").notNull().references(() => users.id),
  fromDate: text("from_date").notNull(),
  toDate: text("to_date").notNull(),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
