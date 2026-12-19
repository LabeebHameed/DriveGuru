import { z } from "zod";
import { checkPickupPoint, pickupPointFields } from "../pickup-point";
import { checkbox, optInt, timeString, uuid, ymdString } from "./form-data";

const optional = <T extends z.ZodType>(s: T) => s.optional();
export const genderValue = z.enum(["female", "male", "other"]);

/** Create a learner (from an enquiry or directly). */
export const learnerSchema = z
  .object({
    leadId: optional(uuid),
    name: z.string().min(2, "Enter the learner's name"),
    phone: z.string().min(6, "Enter a phone number"),
    email: z.email("A valid email is needed for the learner's login"),
    gender: optional(genderValue),
    dateOfBirth: optional(ymdString),
    address: optional(z.string()),
    guardianName: optional(z.string()),
    guardianPhone: optional(z.string()),
    guardianEmail: optional(z.email()),
    courseId: uuid,
    instructorId: optional(uuid),
    vehicleId: optional(uuid),
    pickupAddress: optional(z.string()),
    ...pickupPointFields,
    preferredTime: optional(timeString),
    wantsFemaleInstructor: checkbox,
    lessons: optInt,
    hasLearnerLicence: checkbox,
    llNumber: optional(z.string()),
    llIssuedOn: optional(ymdString),
    initialAmount: optInt,
    method: z.enum(["cash", "card", "upi"]).default("cash"),
  })
  .superRefine(checkPickupPoint)
  .transform((v) => ({ ...v, email: v.email.toLowerCase() }));

export const profileSchema = z.object({
  studentId: uuid,
  name: z.string().min(2, "Enter the learner's name"),
  phone: optional(z.string()),
  email: z.email(),
  gender: optional(genderValue),
  dateOfBirth: optional(ymdString),
  address: optional(z.string()),
  guardianName: optional(z.string()),
  guardianPhone: optional(z.string()),
  guardianEmail: optional(z.email()),
  active: checkbox,
});

export const enrolSchema = z.object({
  studentId: uuid,
  courseId: uuid,
  instructorId: optional(uuid),
  vehicleId: optional(uuid),
  lessons: optInt,
});

export const enrollmentStatus = z.enum(["active", "completed", "cancelled"]);
export const documentType = z.enum(["id_proof", "address_proof", "photo", "learner_licence", "medical_certificate", "other"]);
