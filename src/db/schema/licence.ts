import { integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./users";
import { vehicles } from "./vehicles";

export const licenceStageEnum = pgEnum("licence_stage", [
  "docs_pending",
  "docs_collected",
  "ll_applied",
  "ll_issued",
  "test_booked",
  "test_failed",
  "test_passed",
  "dl_issued",
]);

/** One learner's journey from documents to driving licence. Dates are YYYY-MM-DD. */
export const licenceCases = pgTable("licence_cases", {
  id: uuid("id").primaryKey().defaultRandom(),
  studentId: uuid("student_id").notNull().unique().references(() => users.id),
  stage: licenceStageEnum("stage").notNull().default("docs_pending"),
  llNumber: text("ll_number"),
  llIssuedOn: text("ll_issued_on"),
  /** llIssuedOn + 6 months. */
  llExpiresOn: text("ll_expires_on"),
  /** llIssuedOn + 30 days. */
  testEligibleFrom: text("test_eligible_from"),
  testDate: text("test_date"),
  /** The vehicle they practised in, assigned for test day. */
  testVehicleId: uuid("test_vehicle_id").references(() => vehicles.id),
  firstTestOn: text("first_test_on"),
  attempts: integer("attempts").notNull().default(0),
  dlNumber: text("dl_number"),
  notes: text("notes"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
