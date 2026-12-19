import { departAt, returnAt } from "./depot";
import type { Leg } from "./leg";
import { actualDriveMinutes, endsAtOf, MAX_RIDERS, MIN_STOPS, pickupOf, type RouteLesson } from "./route";
import { shiftBounds, type RouteShift } from "./shift";

export type WarningKind =
  | "tight_gap"
  | "no_pickup_point"
  | "vehicle_type_mismatch"
  | "vehicle_double_booked"
  | "outside_area"
  | "late_return"
  | "under_filled"
  | "over_capacity"
  | "short_drive"
  | "vehicle_not_running"
  | "planned_instructor_on_leave";

/** `error` means the route cannot run as planned (more riders than seats); `warning` is something to look at. */
export type RouteWarning = { kind: WarningKind; level: "warning" | "error"; lessonId: string; message: string };

/** A stop as the warning check sees it: the lesson plus facts the lesson row does not carry. */
export type WarningStop = RouteLesson & {
  label?: string;
  /** Vehicle type the learner's course needs. */
  courseVehicleType?: "car" | "two_wheeler" | null;
  /** Type of the car planned on the lesson. */
  vehicleType?: "car" | "two_wheeler" | null;
  /** Pickup is beyond the service radius. */
  outsideArea?: boolean;
};

/** Another route's use of a car: the same car on two routes at overlapping times is a clash. */
export type CarBooking = { routeKey: string; vehicleId: string | null; from: Date; to: Date };

/** The drive times of the loop, as planned (see `planRoute`). */
export type RouteTiming = { pickupLegs: (Leg | null)[]; dropLegs: (Leg | null)[]; returnLeg: Leg | null; shift: RouteShift };

/** A turn that ended this many minutes short of the lesson is flagged. */
export const SHORT_DRIVE_TOLERANCE_MIN = 5;

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

/**
 * Problems on one route. `stops` are in turn order. `others` are the other routes' car bookings (excluding this route).
 */
export function routeWarnings(stops: WarningStop[], timing: RouteTiming, others: CarBooking[] = []): RouteWarning[] {
  const out: RouteWarning[] = [];
  const add = (kind: WarningKind, lessonId: string, message: string, level: RouteWarning["level"] = "warning") => out.push({ kind, level, lessonId, message });
  const name = (s: WarningStop) => s.label ?? "A learner";

  for (const s of stops) {
    if (!pickupOf(s)) add("no_pickup_point", s.id, `${name(s)} has no pickup point on the map.`);
    if (s.outsideArea) add("outside_area", s.id, `${name(s)}'s pickup is outside the service area.`);
    if (s.courseVehicleType && s.vehicleType && s.courseVehicleType !== s.vehicleType) {
      add("vehicle_type_mismatch", s.id, `${name(s)}'s course needs a ${s.courseVehicleType.replace("_", "-")}, but the planned vehicle is a ${s.vehicleType.replace("_", "-")}.`);
    }
    const actual = actualDriveMinutes(s);
    if (actual !== null && actual < s.durationMinutes - SHORT_DRIVE_TOLERANCE_MIN) {
      add("short_drive", s.id, `${name(s)} drove ${actual} of ${s.durationMinutes} minutes.`);
    }
  }

  if (stops.length > 0 && stops.length < MIN_STOPS) {
    add("under_filled", stops[0]!.id, `Only ${stops.length} learner${stops.length === 1 ? "" : "s"} on this route; aim for at least ${MIN_STOPS}.`);
  }
  if (stops.length > MAX_RIDERS) {
    add("over_capacity", stops[0]!.id, `${stops.length} learners on one route, but the car seats ${MAX_RIDERS} besides the instructor.`, "error");
  }

  if (stops.length > 0) {
    const bounds = shiftBounds(stops[0]!.startsAt, timing.shift);
    const leave = departAt(stops, timing.pickupLegs);
    if (leave && leave < bounds.from) {
      add("tight_gap", stops[0]!.id, `The car would have to leave the school at ${hhmm(leave)}, before the shift starts at ${hhmm(bounds.from)}.`);
    }
    const back = returnAt(stops, timing.dropLegs, timing.returnLeg);
    if (back && back > bounds.to) {
      add("late_return", stops.at(-1)!.id, `The car is back at the school about ${hhmm(back)}, after the shift ends at ${hhmm(bounds.to)}.`);
    }
  }

  // The same car on two routes at overlapping times.
  const clash = new Set<string>();
  for (const s of stops) {
    if (!s.vehicleId) continue;
    const from = s.startsAt;
    const to = endsAtOf(s);
    if (others.some((o) => o.vehicleId === s.vehicleId && o.from < to && from < o.to) && !clash.has(s.vehicleId)) {
      clash.add(s.vehicleId);
      add("vehicle_double_booked", s.id, "The planned car is also on another route at the same time.");
    }
  }
  return out;
}
