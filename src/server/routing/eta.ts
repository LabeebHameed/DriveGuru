import { SCHOOL, type LatLng } from "../geo/school";
import { departAt } from "./depot";
import { estimateLeg, type Leg } from "./leg";
import { pickupOrder as defaultPickupOrder } from "./order";
import { pickupOf, type RouteLesson } from "./route";

export type EtaStop = RouteLesson & { boardedAt?: Date | null };

export type StopEta = {
  lessonId: string;
  /** Position in the whole route (0-based, turn order, finished stops included). */
  index: number;
  /** Learners ahead of this one in turn order who are not taken home yet. */
  stopsAhead: number;
  /** When the car reaches this learner's home; null once they are in the car. */
  pickupEtaAt: Date | null;
  /** When this learner's turn at the wheel starts (their booked start, pushed back by anything running late). */
  driveTurnAt: Date | null;
  /** The next thing to happen for this learner: `pickupEtaAt` while waiting, else `driveTurnAt`. */
  etaAt: Date;
};

/**
 * Expected times for every learner who is still to be picked up or still to drive.
 *
 * Pickups: the car works through the waiting learners in pickup order. The first drive starts from the car (or the school
 * while it has not left) and the rest follow the planned `pickupLegs`; a car that has not left yet departs at `departAt`.
 * Turns: in turn order, each starts at the later of the booked start, the end of the turn before it and the last pickup
 * (a turn never starts early, nor in the past). A learner already driving is not listed.
 */
export function etaForStop(route: EtaStop[], position: LatLng | null, now: Date, pickupLegs: (Leg | null)[], order: number[] = defaultPickupOrder(route)): StopEta[] {
  const school: LatLng = { lat: SCHOOL.lat, lng: SCHOOL.lng };
  const waiting = order.filter((i) => route[i]!.stopStatus === "pending" || route[i]!.stopStatus === "en_route");

  const pickupEta = new Map<number, Date>();
  const leave = position ? now : new Date(Math.max(now.getTime(), departAt(route, pickupLegs)?.getTime() ?? now.getTime()));
  let cursor = leave.getTime();
  let at: LatLng = position ?? school;
  waiting.forEach((i, n) => {
    const target = pickupOf(route[i]!);
    const drive = n === 0 && position && target ? estimateLeg(position, target).durationMin : (pickupLegs[i]?.durationMin ?? (target ? estimateLeg(at, target).durationMin : 0));
    cursor += drive * 60_000;
    pickupEta.set(i, new Date(cursor));
    if (target) at = target;
  });
  const pickupsDone = waiting.length ? cursor : 0;

  const out: StopEta[] = [];
  let prevEnd = 0;
  let ahead = 0;
  route.forEach((stop, index) => {
    const s = stop.stopStatus;
    if (s === "done" || s === "skipped") {
      prevEnd = Math.max(prevEnd, (stop.driveEndedAt ?? new Date(stop.startsAt.getTime() + stop.durationMinutes * 60_000)).getTime());
      return;
    }
    if (s === "driven") {
      prevEnd = Math.max(prevEnd, (stop.driveEndedAt ?? now).getTime());
      ahead++;
      return;
    }
    if (s === "driving") {
      const began = (stop.driveStartedAt ?? now).getTime();
      prevEnd = Math.max(prevEnd, began + stop.durationMinutes * 60_000, now.getTime());
      ahead++;
      return;
    }
    const turn = Math.max(stop.startsAt.getTime(), prevEnd, pickupsDone, now.getTime());
    prevEnd = turn + stop.durationMinutes * 60_000;
    const pickup = pickupEta.get(index) ?? null;
    const driveTurnAt = new Date(turn);
    out.push({ lessonId: stop.id, index, stopsAhead: ahead, pickupEtaAt: pickup, driveTurnAt, etaAt: pickup ?? driveTurnAt });
    ahead++;
  });
  return out;
}
