import { z } from "zod";
import { checkbox, optInt, uuid, ymdString } from "../students/form-data";

export const instructorSchema = z.object({
  id: uuid.optional(),
  name: z.string().min(2, "Enter a name"),
  email: z.email(),
  phone: z.string().optional(),
  gender: z.enum(["female", "male", "other"]).optional(),
  shift: z.enum(["morning", "evening", "both"]),
  hourlyRateInr: optInt,
  dateOfBirth: ymdString.optional(),
  address: z.string().optional(),
  guardianName: z.string().optional(),
  guardianPhone: z.string().optional(),
  active: checkbox,
});

export const leaveSchema = z
  .object({ instructorId: uuid, fromDate: ymdString, toDate: ymdString, reason: z.string().optional() })
  .refine((v) => v.toDate >= v.fromDate, { message: "The end date is before the start date", path: ["toDate"] });
