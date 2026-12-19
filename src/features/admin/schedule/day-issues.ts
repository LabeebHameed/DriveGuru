/** Spots on the day's timetable that need the admin's attention (pure). */
import { overlaps } from "@/server/scheduling/rules";

export type DayLesson = {
  id: string;
  instructorId: string;
  vehicleId: string | null;
  startsAt: Date;
  durationMinutes: number;
  kind?: string;
  status: "scheduled" | "completed" | "cancelled" | "no_show";
};

/** lessonId -> reasons. Only scheduled lessons are checked. */
export function findDayIssues(
  lessons: DayLesson[],
  ctx: { instructorsOnLeave: ReadonlySet<string>; unavailableVehicles: ReadonlySet<string> },
): Map<string, string[]> {
  const issues = new Map<string, string[]>();
  const add = (id: string, msg: string) => issues.set(id, [...(issues.get(id) ?? []), msg]);
  const live = lessons.filter((l) => l.status === "scheduled" || l.status === "completed");

  for (const l of lessons) {
    if (l.status !== "scheduled") continue;
    if (ctx.instructorsOnLeave.has(l.instructorId)) add(l.id, "Instructor on leave");
    if (!l.vehicleId && l.kind !== "simulator" && l.kind !== "theory") add(l.id, "No vehicle");
    if (l.vehicleId && ctx.unavailableVehicles.has(l.vehicleId)) add(l.id, "Vehicle unavailable");
    for (const o of live) {
      if (o.id === l.id || !overlaps(l.startsAt, l.durationMinutes, o.startsAt, o.durationMinutes)) continue;
      if (o.instructorId === l.instructorId) add(l.id, "Instructor double-booked");
      if (l.vehicleId && o.vehicleId === l.vehicleId) add(l.id, "Vehicle double-booked");
    }
  }
  return issues;
}
