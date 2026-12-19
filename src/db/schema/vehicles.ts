import { pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";
import { vehicleTypeEnum } from "./courses";

export const vehicleStatusEnum = pgEnum("vehicle_status", ["available", "in_service", "retired"]);

export const vehicles = pgTable("vehicles", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  type: vehicleTypeEnum("type").notNull(),
  regNumber: text("reg_number").notNull().unique(),
  status: vehicleStatusEnum("status").notNull().default("available"),
});
