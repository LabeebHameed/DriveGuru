import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { vehicles } from "@/db/schema";
import { schoolDay } from "@/features/student/report";
import { paperStatus } from "./papers";

/** Paperwork status of the car the instructor has out (null when none). */
export async function getMyPapers(instructorId: string, now = new Date()) {
  const [car] = await (await getDb()).select().from(vehicles).where(eq(vehicles.instructor, instructorId));
  if (!car) return null;
  const today = schoolDay(now);
  return {
    vehicleId: car.id,
    items: [
      { label: "Registration", ...paperStatus(car.registrationUntil, today) },
      { label: "Insurance", ...paperStatus(car.insuranceUntil, today) },
      { label: "Pollution", ...paperStatus(car.pollutionUntil, today) },
    ],
  };
}
export type Papers = NonNullable<Awaited<ReturnType<typeof getMyPapers>>>;
