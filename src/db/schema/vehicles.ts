import { integer, timestamp, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { users } from "./users";
import { lessons } from "./lessons";
import { vehicleTypeEnum } from "./courses";

export const vehicleStatusEnum = pgEnum("vehicle_status", ["available", "in_service", "retired"]);

export const vehicles = pgTable("vehicles", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  type: vehicleTypeEnum("type").notNull(),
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
