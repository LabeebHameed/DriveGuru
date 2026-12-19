import { pgEnum } from "drizzle-orm/pg-core";

export const vehicleTypeEnum = pgEnum("vehicle_type", ["two_wheeler", "car"]);
