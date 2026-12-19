import { boolean, doublePrecision, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { courses } from "./courses";
import { vehicleTypeEnum } from "./enums";
import { users } from "./users";

export const leadSourceEnum = pgEnum("lead_source", ["call", "walk_in", "whatsapp", "website", "referral"]);
export const leadStatusEnum = pgEnum("lead_status", ["new", "contacted", "trial_booked", "converted", "lost"]);

/** An enquiry, from the first call until it becomes a learner (or is lost). */
export const leads = pgTable("leads", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  email: text("email"),
  source: leadSourceEnum("source").notNull(),
  vehicleType: vehicleTypeEnum("vehicle_type"),
  courseId: uuid("course_id").references(() => courses.id),
  hasLearnerLicence: boolean("has_learner_licence").notNull().default(false),
  pickupAddress: text("pickup_address"),
  pickupLat: doublePrecision("pickup_lat"),
  pickupLng: doublePrecision("pickup_lng"),
  /** Admin ticked "Allow outside service area". */
  outsideAreaOverride: boolean("outside_area_override").notNull().default(false),
  preferredTime: text("preferred_time"),
  wantsFemaleInstructor: boolean("wants_female_instructor").notNull().default(false),
  notes: text("notes"),
  status: leadStatusEnum("status").notNull().default("new"),
  followUpOn: text("follow_up_on"),
  /** Set when converted. */
  studentId: uuid("student_id").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
