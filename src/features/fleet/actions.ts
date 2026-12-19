"use server";

import { revalidatePath } from "next/cache";
import { createHash } from "node:crypto";
import { getTodaysLessons } from "@/features/instructor/queries";
import { getSession, requireRole } from "@/server/auth/session";
import { sendPickup } from "@/features/student/dispatch";
import { fleetFor, operate, type Command } from "./store";

export async function run(action:Command,id:string,since?:string,lesson?:string) {
  const session = await getSession();
  if (!session) return "Sign in again.";
  if (session.role === "student") return "Respond to your instructor’s pickup request first.";
  try {
    const error = await operate(session.role,session.sub,action,id,since,lesson);
    if (!error) revalidatePath("/"+session.role);
    return error;
  } catch {
    return "Could not update vehicle. Refresh to check the latest assignment.";
  }
}


export async function notifyPickup(lesson:string,vehicle:string, arrived = true) {
  return sendPickup(lesson,vehicle,arrived);
}

export async function instructorRevision() {
  const { sub } = await requireRole("instructor");
  const data = await Promise.all([fleetFor(sub), getTodaysLessons(sub)]);
  return createHash("sha256").update(JSON.stringify(data)).digest("hex");
}
