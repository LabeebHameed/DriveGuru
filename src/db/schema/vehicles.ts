import { date, integer, timestamp, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { users } from "./users";
import { lessons } from "./lessons";
import { vehicleTypeEnum } from "./courses";

export const vehicleStatusEnum = pgEnum("vehicle_status", ["available", "in_service", "retired"]);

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
});

export const pickups = pgTable("pickups", {
  lesson: uuid("lesson").primaryKey().references(() => lessons.id, { onDelete: "cascade" }),
  vehicle: uuid("vehicle").notNull().references(() => vehicles.id, { onDelete: "cascade" }),
  student: uuid("student").notNull().references(() => users.id).unique(),
  confirmed: timestamp("confirmed", { withTimezone: true }),
  driving: timestamp("driving", { withTimezone: true }),
  finished: timestamp("finished", { withTimezone: true }),
});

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
