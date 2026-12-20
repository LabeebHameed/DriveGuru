"use server";

import { createHash } from "node:crypto";
import { requireRole, isGuardian } from "@/server/auth/session";
import { operate } from "@/features/fleet/store";
import { checkIns } from "@/features/student/check-in";
import { getStudentDashboard } from "@/features/student/queries";

type Command =
  | { kind: "answer"; id: string; yes: boolean }
  | { kind: "scan"; id: string; code: string };

export async function arrivalStatus(command?: Command) {
  const session = await requireRole("student");
  if (isGuardian(session)) throw new Error("Student check-in requires a student login.");
  const { sub } = session;
  return resolveArrival(sub, await getStudentDashboard(sub), command);
}

export async function studentUpdates() {
  const session = await requireRole("student");
  if (isGuardian(session)) throw new Error("Student check-in requires a student login.");
  const { sub } = session;
  const data = await getStudentDashboard(sub);
  return {
    revision: createHash("sha256").update(JSON.stringify(data)).digest("hex"),
    status: await resolveArrival(sub, data),
  };
}

async function resolveArrival(sub: string, data: Awaited<ReturnType<typeof getStudentDashboard>>, command?: Command) {
  let record = data?.invitation;
  if (!record) return null;
  const pickup = data?.pickup;
  if (!pickup || data.ride) {
    await checkIns.clear(sub, record.id);
    return null;
  }

  if (command?.kind === "answer" && typeof command.yes === "boolean") {
    if (record.id !== command.id) return null;
    record = await checkIns.answer(sub, record.id, command.yes);
    if (!record) return null;
  }
  let message = "";
  if (command?.kind === "scan") {
    if (record.id !== command.id || record.phase !== "ready" || typeof command.code !== "string") return null;
    message = await operate("student", sub, "scan", command.code, pickup.assigned, record.lesson, pickup.vehicleId);
    if (!message) {
      await checkIns.clear(sub, record.id);
      return null;
    }
  }
  const { id, phase, name, expires } = record;
  return { message, id, phase, name, expires, model: pickup.model, registration: pickup.registration };
}
