import { schoolDay } from "./report";

export type Slot = {
  startsAt: string;
  durationMinutes: number;
  instructorId: string;
  instructorName: string;
  vehicleId: string;
};

export type Period = { startsAt: string; durationMinutes: number };

export function validDay(day: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) &&
    schoolDay(new Date(day)) === day;
}

export function overlaps(a: Period, b: Period) {
  const first = Date.parse(a.startsAt);
  const second = Date.parse(b.startsAt);
  return first < second + b.durationMinutes * 60000 && second < first + a.durationMinutes * 60000;
}

export function choices(slots: Slot[], current: Period, busy: Period[], day: string, now: number) {
  // The school API orders preferred instructors and vehicles first for each start.
  const times = new Map<number, Slot>();
  for (const slot of slots) {
    const time = Date.parse(slot.startsAt);
    if (!Number.isFinite(time) || time <= now || time === Date.parse(current.startsAt) ||
        slot.durationMinutes !== current.durationMinutes || schoolDay(new Date(time)) !== day ||
        times.has(time) || busy.some(other => overlaps(slot, other))) continue;
    times.set(time, slot);
  }
  return Array.from(times.values()).sort((a,b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}

// The base development database has no shift or vehicle assignment tables.
// Keep its assigned instructor and use the school's 15-minute grid in IST.
export function localSlots(day: string, current: Slot, busy: Period[], now: number) {
  const start = Date.parse(day + "T06:00:00+05:30");
  const end = Date.parse(day + "T20:00:00+05:30");
  const slots: Slot[] = [];
  for (let t = start; t + current.durationMinutes * 60000 <= end; t += 900000) {
    slots.push({ ...current, startsAt: new Date(t).toISOString() });
  }
  return choices(slots, current, busy, day, now);
}

const clock = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true,
});

export const startTime = (start: Date) => clock.format(start);

export function timeRange(start: Date, minutes: number) {
  return clock.format(start) + " – " + clock.format(new Date(start.getTime() + minutes * 60000));
}
