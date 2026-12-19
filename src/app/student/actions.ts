"use server";

import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { vehicles } from "@/db/schema";
import { requireRole } from "@/server/auth/session";
import { checkIns } from "@/features/student/check-in";
import { demoCheckIns, getDemoPickup } from "@/features/student/demo";
import { getStudentDashboard } from "@/features/student/queries";

type Command =
  | { kind: "start" }
  | { kind: "answer"; id: string; yes: boolean }
  | { kind: "scan"; id: string; code: string }
  | { kind: "reset"; id: string };

export async function arrivalStatus(command?: Command) {
  const { sub } = await requireRole("student");
  const live = checkIns.current(sub);
  const demo = !live && process.env.NODE_ENV === "development";
  if (!live && !demo) return null;
  const store = demo ? demoCheckIns : checkIns;
  if (!store.current(sub) && command?.kind !== "start") return null;

  const data = await getStudentDashboard(sub);
  const lesson = data?.next;
  if (!lesson || !data || (demo && data.schoolSchedule)) return null;
  const pickup = demo ? await getDemoPickup(data.vehicleType) : data.pickup;
  if (!pickup || checkIns.current(sub) !== live) return null;

  if (live) {
    const previous = demoCheckIns.current(sub);
    if (previous) demoCheckIns.clear(sub, previous.id);
  } else if (demo && command?.kind === "start") {
    store.send({ student: sub, lesson: lesson.id, instructor: lesson.instructorId,
      name: lesson.instructor, pickup }, true);
  }

  const record = store.current(sub);
  if (!record) return null;
  if (record.lesson !== lesson.id || record.instructor !== lesson.instructorId ||
      record.pickup.vehicleId !== pickup.vehicleId) {
    store.clear(sub, record.id);
    return null;
  }
  if (demo && command?.kind === "reset") {
    store.clear(sub, command.id);
    return null;
  }
  if (command?.kind === "answer" && typeof command.yes === "boolean") {
    store.answer(sub, command.id, command.yes);
  }
  let mismatch = false;
  if (command?.kind === "scan") {
    const db = await getDb();
    const [vehicle] = await db.select().from(vehicles).where(eq(vehicles.id, pickup.vehicleId));
    if (!vehicle || vehicle.status !== "available" || vehicle.type !== data.vehicleType ||
        vehicle.regNumber !== pickup.registration || vehicle.name !== pickup.model ||
        checkIns.current(sub) !== live || store.current(sub) !== record) return null;
    const result = store.scan(sub, command.id, command.code);
    if (result === "expired") return null;
    mismatch = result === "mismatch";
  }
  const { id, phase, name, expires } = record;
  return { id, phase, name, expires, demo, mismatch, model: pickup.model, registration: pickup.registration };
}
