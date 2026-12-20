/** Trace a traffic fine to the lesson running in that vehicle at that moment (pure). */

export type TraceLesson = {
  id: string;
  vehicleId: string | null;
  instructorId: string;
  studentId: string | null;
  startsAt: Date;
  durationMinutes: number;
  driveStartedAt?: Date | null;
  driveEndedAt?: Date | null;
  status: string;
};

export type FineTrace = { lessonId: string; instructorId: string; studentId: string | null };

/** startsAt <= t < startsAt + duration, same vehicle, status scheduled or completed. */
export function traceFine(vehicleId: string, occurredAt: Date, lessons: TraceLesson[]): FineTrace | null {
  const t = occurredAt.getTime();
  const candidates = lessons.filter(l => l.vehicleId === vehicleId && ["scheduled", "completed"].includes(l.status));
  // Prefer the recorded turn over the timetable if one learner drove into the next slot.
  const hit = candidates.find(l => l.driveStartedAt && l.driveStartedAt.getTime() <= t &&
    t < (l.driveEndedAt?.getTime() ?? l.driveStartedAt.getTime() + l.durationMinutes * 60_000))
    ?? candidates.find(l => !l.driveStartedAt && l.startsAt.getTime() <= t && t < l.startsAt.getTime() + l.durationMinutes * 60_000);
  return hit ? { lessonId: hit.id, instructorId: hit.instructorId, studentId: hit.studentId } : null;
}
