import { boolean, date, doublePrecision, index, integer, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { vehicleTypeEnum } from "./enums";
import { users } from "./users";

export const vehicleStatusEnum = pgEnum("vehicle_status", ["available", "in_service", "breakdown", "retired"]);
export const fineStatusEnum = pgEnum("fine_status", ["unpaid", "paid", "recovered"]);

export const vehicles = pgTable("vehicles", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  type: vehicleTypeEnum("type").notNull(),
  registrationUntil: date("registration_until"),
  insuranceUntil: date("insurance_until"),
  pollutionUntil: date("pollution_until"),
  qr: uuid("qr").defaultRandom().notNull().unique(),
  instructor: uuid("instructor").references(() => users.id).unique(),
  assigned: timestamp("assigned", { withTimezone: true }),
  capacity: integer("capacity").notNull().default(1),
  regNumber: text("reg_number").notNull().unique(),
  status: vehicleStatusEnum("status").notNull().default("available"),
  dualControl: boolean("dual_control").notNull().default(false),
  odometerKm: integer("odometer_km").notNull().default(0),
  /** Papers: YYYY-MM-DD due dates. */
  insuranceExpiresOn: text("insurance_expires_on"),
  pucExpiresOn: text("puc_expires_on"),
  fitnessExpiresOn: text("fitness_expires_on"),
  nextServiceDueOn: text("next_service_due_on"),
  /** Who gets breakdown alerts first (fleet manager / admin). */
  contactUserId: uuid("contact_user_id").references(() => users.id),
  /** Random 32 bytes (hex). Part of the QR signature: rotating it kills printed stickers. */
  // Rows inserted without one (the student/instructor apps' tests and demo fleet) get a fresh secret from the app side.
  qrSecret: text("qr_secret").notNull().$defaultFn(() => randomBytes(32).toString("hex")),
});

export const vehicleServices = pgTable("vehicle_services", {
  id: uuid("id").primaryKey().defaultRandom(),
  vehicleId: uuid("vehicle_id").notNull().references(() => vehicles.id),
  servicedOn: text("serviced_on").notNull(),
  costInr: integer("cost_inr").notNull(),
  odometerKm: integer("odometer_km"),
  notes: text("notes"),
});

export const fuelLogs = pgTable("fuel_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  vehicleId: uuid("vehicle_id").notNull().references(() => vehicles.id),
  filledOn: text("filled_on").notNull(),
  litres: integer("litres").notNull(),
  costInr: integer("cost_inr").notNull(),
  odometerKm: integer("odometer_km"),
});

export const breakdowns = pgTable("breakdowns", {
  id: uuid("id").primaryKey().defaultRandom(),
  vehicleId: uuid("vehicle_id").notNull().references(() => vehicles.id),
  reportedById: uuid("reported_by_id").references(() => users.id),
  reportedAt: timestamp("reported_at", { withTimezone: true }).notNull().defaultNow(),
  description: text("description").notNull(),
  repairCostInr: integer("repair_cost_inr"),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
});

export const fines = pgTable("fines", {
  id: uuid("id").primaryKey().defaultRandom(),
  vehicleId: uuid("vehicle_id").notNull().references(() => vehicles.id),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
  amountInr: integer("amount_inr").notNull(),
  reason: text("reason").notNull(),
  /** Traced from the lesson running in that vehicle at occurredAt. */
  lessonId: uuid("lesson_id"),
  instructorId: uuid("instructor_id").references(() => users.id),
  studentId: uuid("student_id").references(() => users.id),
  status: fineStatusEnum("status").notNull().default("unpaid"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** An instructor having a car out (QR checkout) until check-in. */
export const vehicleAssignments = pgTable(
  "vehicle_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    vehicleId: uuid("vehicle_id").notNull().references(() => vehicles.id),
    instructorId: uuid("instructor_id").notNull().references(() => users.id),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    startOdometerKm: integer("start_odometer_km"),
    endOdometerKm: integer("end_odometer_km"),
  },
  (t) => [
    // One open assignment per car and per instructor.
    uniqueIndex("vehicle_assignments_open_vehicle").on(t.vehicleId).where(sql`${t.endedAt} is null`),
    uniqueIndex("vehicle_assignments_open_instructor").on(t.instructorId).where(sql`${t.endedAt} is null`),
  ],
);

/** GPS breadcrumbs sent by the instructor's phone while a car is checked out. */
export const vehiclePositions = pgTable(
  "vehicle_positions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    assignmentId: uuid("assignment_id").notNull().references(() => vehicleAssignments.id),
    vehicleId: uuid("vehicle_id").notNull().references(() => vehicles.id),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    speedKmh: doublePrecision("speed_kmh"),
    heading: doublePrecision("heading"),
    accuracyM: doublePrecision("accuracy_m"),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("vehicle_positions_vehicle_recorded").on(t.vehicleId, t.recordedAt.desc())],
);

export const reports = pgTable("vehicle_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  vehicle: uuid("vehicle").notNull().references(() => vehicles.id, {onDelete:"cascade"}),
  author: uuid("author").notNull().references(() => users.id),
  created: timestamp("created", {withTimezone:true}).defaultNow().notNull(),
  kind: text("kind").notNull(),
  note: text("note").notNull(),
  amount: integer("amount_paise"),
  receipt: text("receipt"),
  mime: text("mime"),
  bill: text("bill"),
  repair: text("repair"),
});
