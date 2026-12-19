"use server";

import { createHash } from "node:crypto";
import { requireRole } from "@/server/auth/session";
import { operate } from "@/features/fleet/store";
import { checkIns } from "@/features/student/check-in";
import { getStudentDashboard } from "@/features/student/queries";

type Command =
  | { kind: "answer"; id: string; yes: boolean }
  | { kind: "scan"; id: string; code: string };

export async function arrivalStatus(command?: Command) {
  const { sub } = await requireRole("student");
  return resolveArrival(sub, await getStudentDashboard(sub), command);
}

export async function studentUpdates() {
  const { sub } = await requireRole("student");
  const data = await getStudentDashboard(sub);
  return {
    revision: createHash("sha256").update(JSON.stringify(data)).digest("hex"),
    status: await resolveArrival(sub, data),
  };
}

async function resolveArrival(sub: string, data: Awaited<ReturnType<typeof getStudentDashboard>>, command?: Command) {
  const record = checkIns.current(sub);
  if (!record) return null;
  const pickup = data?.pickup;
  if (!pickup || data.ride) {
    checkIns.clear(sub, record.id);
    return null;
  }

  if (command?.kind === "answer" && typeof command.yes === "boolean") {
    checkIns.answer(sub, command.id, command.yes);
  }
  let message = "";
  if (command?.kind === "scan") {
    if (record.id !== command.id || record.phase !== "ready" || typeof command.code !== "string") return null;
    message = await operate("student", sub, "scan", command.code, pickup.assigned, record.lesson, pickup.vehicleId);
    if (!message) {
      checkIns.clear(sub, record.id);
      return null;
    }
  }
  const { id, phase, name, expires } = record;
  return { message, id, phase, name, expires, model: pickup.model, registration: pickup.registration };
}
