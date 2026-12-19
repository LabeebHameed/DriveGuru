import { paperStatus, type PaperDates } from "@/features/admin/fleet/papers";

export type RunnableVehicle = Pick<PaperDates, "insuranceExpiresOn" | "pucExpiresOn" | "fitnessExpiresOn"> & { status: "available" | "in_service" | "breakdown" | "retired" };

const PAPERS = [
  ["insuranceExpiresOn", "Insurance"],
  ["pucExpiresOn", "PUC"],
  ["fitnessExpiresOn", "Fitness"],
] as const;

/** Why a vehicle cannot be on the road on `date` (YYYY-MM-DD), or null when it is running. Next-service dates do not count. */
export function notRunningReason(v: RunnableVehicle, date: string): string | null {
  if (v.status === "breakdown") return "broken down";
  if (v.status === "in_service") return "in service";
  if (v.status === "retired") return "retired";
  for (const [key, label] of PAPERS) if (paperStatus(v[key], date) === "expired") return `${label} expired`;
  return null;
}

/** A running vehicle: status `available` and insurance, PUC and fitness not expired on `date`. */
export const isRunning = (v: RunnableVehicle, date: string) => notRunningReason(v, date) === null;
