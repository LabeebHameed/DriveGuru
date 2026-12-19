"use server";

import { requireRole } from "@/server/auth/session";
import { checkIns } from "@/features/student/check-in";
import { demoCheckIns, simulateScan, startDemo } from "@/features/student/demo";
import { getStudentDashboard } from "@/features/student/queries";

type Command =
  | { kind: "start" }
  | { kind: "answer"; id: string; yes: boolean }
  | { kind: "scan" | "reset"; id: string };

export async function arrivalStatus(command?: Command) {
  const { sub } = await requireRole("student");
  const live = checkIns.current(sub);
  const demo = !live && process.env.NODE_ENV === "development";
  if (!live && !demo) return null;

  if (live || command?.kind === "start") {
    const data = await getStudentDashboard(sub);
    if (live) {
      const previous = demoCheckIns.current(sub);
      if (previous) demoCheckIns.clear(sub, previous.id);
      if (!data?.pickup || data.next?.id !== live.lesson ||
          live.instructor !== data.next.instructorId) return null;
    } else if (demo && data) {
      startDemo(sub, data.next?.instructor ?? "Dawn");
    }
  }

  const store = demo ? demoCheckIns : checkIns;
  if (command?.kind === "answer" && typeof command.yes === "boolean") {
    store.answer(sub, command.id, command.yes);
  }
  if (demo && command?.kind === "scan") simulateScan(sub, command.id);
  if (demo && command?.kind === "reset") demoCheckIns.clear(sub, command.id);

  const record = store.current(sub);
  if (!record) return null;
  const { id, phase, name, image, expires } = record;
  return { id, phase, name, image, expires, demo };
}
