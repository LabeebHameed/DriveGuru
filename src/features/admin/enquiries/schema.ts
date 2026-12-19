import { z } from "zod";
import { checkPickupPoint, pickupPointFields } from "../pickup-point";
import { checkbox, timeString, uuid, ymdString } from "../students/form-data";
import { LEAD_SOURCES, LEAD_STATUSES } from "./logic";

export const leadSchema = z
  .object({
    name: z.string().min(2, "Enter a name"),
    phone: z.string().min(6, "Enter a phone number"),
    email: z.email().optional(),
    source: z.enum(LEAD_SOURCES),
    vehicleType: z.enum(["two_wheeler", "car"]).optional(),
    courseId: uuid.optional(),
    hasLearnerLicence: checkbox,
    pickupAddress: z.string().optional(),
    ...pickupPointFields,
    preferredTime: timeString.optional(),
    wantsFemaleInstructor: checkbox,
    notes: z.string().optional(),
    followUpOn: ymdString.optional(),
  })
  .superRefine(checkPickupPoint);

export const trialSchema = z.object({
  leadId: uuid,
  instructorId: uuid,
  /** Optional: a car trial takes the car of the route it joins, a scooter trial any free running scooter. */
  vehicleId: uuid.optional(),
  date: ymdString,
  time: timeString,
});

export const statusSchema = z.object({ leadId: uuid, status: z.enum(LEAD_STATUSES) });
