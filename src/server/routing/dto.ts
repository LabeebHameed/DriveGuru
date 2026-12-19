import { SCHOOL } from "../geo/school";
import { actualDriveMinutes } from "./route";
import type { RouteView } from "./routes";

/** GeoJSON LineString for a [lng, lat] path (null when there is nothing to draw). */
export const lineString = (path: [number, number][]) => (path.length >= 2 ? { type: "LineString" as const, coordinates: path } : null);

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

/** A route as the instructor and admin screens see it. */
export function routeDto(r: RouteView) {
  return {
    key: r.key,
    routeId: r.routeId,
    status: r.status,
    date: r.date,
    shift: r.shift,
    instructor: r.instructor,
    plannedInstructorId: r.plannedInstructorId,
    car: r.car,
    assignmentId: r.assignmentId,
    position: r.position ? { ...r.position, recordedAt: r.position.recordedAt.toISOString() } : null,
    stops: r.stops.map((s, i) => {
      const eta = r.etas.find((e) => e.lessonId === s.id);
      return {
        lessonId: s.id,
        order: i + 1,
        startsAt: s.startsAt.toISOString(),
        endsAt: new Date(s.startsAt.getTime() + s.durationMinutes * 60_000).toISOString(),
        durationMinutes: s.durationMinutes,
        kind: s.kind,
        lessonStatus: s.status,
        stopStatus: s.stopStatus,
        boardedAt: iso(s.boardedAt),
        driveStartedAt: iso(s.driveStartedAt),
        driveEndedAt: iso(s.driveEndedAt),
        droppedAt: iso(s.droppedAt),
        driveMinutes: { planned: s.durationMinutes, actual: actualDriveMinutes(s) },
        pickupOrder: r.pickupOrder.indexOf(i) + 1,
        dropOrder: r.dropOrder.indexOf(i) + 1,
        learner: { id: s.studentId, name: s.studentName, phone: s.studentPhone },
        pickup: s.pickupLat != null && s.pickupLng != null ? { lat: s.pickupLat, lng: s.pickupLng, address: s.pickupAddress } : null,
        pickupLeg: leg(r.pickupLegs[i]),
        dropLeg: leg(r.dropLegs[i]),
        pickupEtaAt: eta?.pickupEtaAt ? eta.pickupEtaAt.toISOString() : null,
        driveTurnAt: eta?.driveTurnAt ? eta.driveTurnAt.toISOString() : null,
        etaAt: eta ? eta.etaAt.toISOString() : null,
        stopsAhead: eta ? eta.stopsAhead : null,
      };
    }),
    returnLeg: leg(r.returnLeg),
    departAt: iso(r.departAt),
    returnAt: iso(r.returnAt),
    school: { lat: SCHOOL.lat, lng: SCHOOL.lng },
    path: lineString(r.path),
    estimated: r.estimated,
    warnings: r.warnings,
  };
}

const round = (n: number) => Math.round(n * 10) / 10;
const leg = (l: { distanceKm: number; durationMin: number } | null | undefined) => (l ? { distanceKm: round(l.distanceKm), durationMin: round(l.durationMin) } : null);
