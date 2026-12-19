export type RouteShift = "morning" | "evening";

/** Which half of the day a lesson belongs to: before 13:00 local is morning. */
export function shiftOf(date: Date): RouteShift {
  return date.getHours() < 13 ? "morning" : "evening";
}

/** Working hours of a shift, local time: the car may leave the school no earlier than `from` and is due back by `to`. */
export const SHIFT_HOURS: Record<RouteShift, { from: number; to: number }> = {
  morning: { from: 6, to: 13 },
  evening: { from: 13, to: 20 },
};

/** The shift's opening and closing time on the day of `day`. */
export function shiftBounds(day: Date, shift: RouteShift): { from: Date; to: Date } {
  const at = (h: number) => {
    const d = new Date(day);
    d.setHours(h, 0, 0, 0);
    return d;
  };
  return { from: at(SHIFT_HOURS[shift].from), to: at(SHIFT_HOURS[shift].to) };
}
