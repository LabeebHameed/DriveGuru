import { boolean, doublePrecision, integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { vehicleTypeEnum } from "./enums";
import { users } from "./users";
import { vehicles } from "./vehicles";

export { vehicleTypeEnum };
export const enrollmentStatusEnum = pgEnum("enrollment_status", ["active", "completed", "cancelled"]);

export const courses = pgTable("courses", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  vehicleType: vehicleTypeEnum("vehicle_type").notNull(),
  /** School fee before GST. For pay-per-lesson courses (Refresher) this is the price per lesson. */
  priceInr: integer("price_inr").notNull(),
  /** Null for pay-per-lesson courses (Refresher). */
  lessonCount: integer("lesson_count"),
  lessonMinutes: integer("lesson_minutes").notNull(),
  description: text("description"),
  /** Price of each extra lesson after the course runs out. */
  extraLessonPriceInr: integer("extra_lesson_price_inr").notNull().default(450),
  simulatorSessions: integer("simulator_sessions").notNull().default(0),
  includesPickup: boolean("includes_pickup").notNull().default(false),
  includesTheory: boolean("includes_theory").notNull().default(false),
  /** Licence help, RTO test booking and the school car on test day. */
  includesLicence: boolean("includes_licence").notNull().default(false),
  /** Government (RTO) fees collected on behalf of the learner; shown apart, no GST. */
  govtFeeInr: integer("govt_fee_inr").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

export const enrollments = pgTable("enrollments", {
  graduationMessage: text("graduation_message"),
  id: uuid("id").primaryKey().defaultRandom(),
  studentId: uuid("student_id").notNull().references(() => users.id),
  courseId: uuid("course_id").notNull().references(() => courses.id),
  status: enrollmentStatusEnum("status").notNull().default("active"),
  /** Preferred instructor and the car/scooter the learner practises in (used on test day). */
  instructorId: uuid("instructor_id").references(() => users.id),
  vehicleId: uuid("vehicle_id").references(() => vehicles.id),
  pickupAddress: text("pickup_address"),
  pickupLat: doublePrecision("pickup_lat"),
  pickupLng: doublePrecision("pickup_lng"),
  /** Admin ticked "Allow outside service area". */
  outsideAreaOverride: boolean("outside_area_override").notNull().default(false),
  /** Preferred time of day, e.g. "07:00". */
  preferredTime: text("preferred_time"),
  wantsFemaleInstructor: boolean("wants_female_instructor").notNull().default(false),
  /** E-signature on the learner's phone: typed full name + timestamp. */
  signedName: text("signed_name"),
  signedAt: timestamp("signed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
