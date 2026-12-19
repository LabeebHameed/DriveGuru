import { gridStarts } from "@/server/scheduling/slot-grid";
import { OPEN_HOUR, CLOSE_HOUR, overlaps, withinShift } from "@/server/scheduling/rules";
import type { DaySchedule } from "./queries";

type Availability = {
  instructors: Pick<DaySchedule["instructors"][number], "id" | "onLeave" | "shift">[];
  vehicles: Pick<DaySchedule["vehicles"][number], "id" | "type" | "status">[];
  lessons: Pick<DaySchedule["lessons"][number], "startsAt" | "durationMinutes" | "instructorId" | "vehicleId" | "status">[];
  enrollments: Pick<DaySchedule["enrollments"][number], "type" | "minutes">[];
};

export const minutes = (d: Date) => d.getHours() * 60 + d.getMinutes();
export const position = (n: number) => ((n - OPEN_HOUR * 60) / ((CLOSE_HOUR - OPEN_HOUR) * 60)) * 100;
export const spanPercent = (duration: number) => position(OPEN_HOUR * 60 + duration);
export const clock = (n: number) => [Math.floor(n / 60), n % 60].map(v => String(v).padStart(2, "0")).join(":");

// Keep free resources grouped by course requirements instead of materializing
// every possible learner, vehicle and instructor combination.
export function openings(day: Date, data: Availability, now = new Date()) {
  const busy = data.lessons.filter(l => l.status === "scheduled" || l.status === "completed");
  const requirements = new Map(data.enrollments.map(e => [e.type + e.minutes, e]));
  return [...requirements.values()].flatMap(({ type, minutes: duration }) =>
    gridStarts(day, duration).flatMap(start => {
      if (start < now) return [];
      const blocked = busy.filter(l => overlaps(start, duration, l.startsAt, l.durationMinutes));
      const instructors = data.instructors.filter(i => !i.onLeave && withinShift(i.shift, start, duration)
        && !blocked.some(l => l.instructorId === i.id)).map(i => i.id);
      const vehicles = data.vehicles.filter(v => v.type === type && v.status === "available"
        && !blocked.some(l => l.vehicleId === v.id)).map(v => v.id);
      return instructors.length && vehicles.length ? [{ start: minutes(start), duration, type, instructors, vehicles }] : [];
    })
  ).sort((a,b) => a.start - b.start);
}
export type Opening = ReturnType<typeof openings>[number];
