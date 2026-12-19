/** Trace a traffic fine to the lesson running in that vehicle at that moment (pure). */

export type TraceLesson = {
  id: string;
  vehicleId: string | null;
  instructorId: string;
  studentId: string | null;
  startsAt: Date;
  durationMinutes: number;
  status: string;
};

export type FineTrace = { lessonId: string; instructorId: string; studentId: string | null };

/** startsAt <= t < startsAt + duration, same vehicle, status scheduled or completed. */
export function traceFine(vehicleId: string, occurredAt: Date, lessons: TraceLesson[]): FineTrace | null {
  const t = occurredAt.getTime();
  const hit = lessons.find((l) => {
    if (l.vehicleId !== vehicleId) return false;
    if (l.status !== "scheduled" && l.status !== "completed") return false;
    const start = l.startsAt.getTime();
    return start <= t && t < start + l.durationMinutes * 60_000;
  });
  return hit ? { lessonId: hit.id, instructorId: hit.instructorId, studentId: hit.studentId } : null;
}
