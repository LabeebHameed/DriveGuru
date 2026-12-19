import { z } from "zod";
import { checkbox, int, optInt, uuid } from "../students/form-data";

/** Course settings. A blank lesson count means pay-per-lesson (Refresher). */
export const courseSchema = z.object({
  id: uuid,
  name: z.string().min(2, "Enter a course name"),
  priceInr: int(0),
  lessonCount: optInt,
  lessonMinutes: int(10),
  extraLessonPriceInr: int(0),
  govtFeeInr: int(0),
  simulatorSessions: int(0),
  description: z.string().optional(),
  includesPickup: checkbox,
  includesTheory: checkbox,
  includesLicence: checkbox,
  active: checkbox,
});
