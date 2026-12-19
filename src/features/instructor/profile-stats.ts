/** Pure aggregation for the instructor profile (no database access). All dates in India time. */
const IST_MS = 330 * 60_000;

export type StatLesson = {
  startsAt: Date;
  durationMinutes: number;
  status: string;
  driveStartedAt: Date | null;
  driveEndedAt: Date | null;
  studentId: string;
};

export type ProfileStats = {
  lessons: number;
  /** Hours on the road this month, one decimal. */
  hours: number;
  /** Share (0-100) of lessons whose drive began within 5 minutes of the start time; null when none has a drive start. */
  onTimePct: number | null;
  students: number;
  /** Lessons per day, Monday to Sunday of the current week (cancelled ones excluded). */
  week: number[];
  weekTotal: number;
  /** Index (0 = Monday) of today in `week`. */
  today: number;
};

const ist = (d: Date) => new Date(d.getTime() + IST_MS);

export function summarize(rows: StatLesson[], now = new Date()): ProfileStats {
  const n = ist(now);
  const month = n.getUTCFullYear() * 12 + n.getUTCMonth();
  const today = (n.getUTCDay() + 6) % 7;
  const weekStart = Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() - today);

  const done = rows.filter((r) => {
    const t = ist(r.startsAt);
    return r.status === "completed" && t.getUTCFullYear() * 12 + t.getUTCMonth() === month;
  });
  const minutes = done.reduce((sum, r) => sum + (r.driveStartedAt && r.driveEndedAt
    ? Math.max(0, (r.driveEndedAt.getTime() - r.driveStartedAt.getTime()) / 60_000) : r.durationMinutes), 0);
  const timed = done.filter((r) => r.driveStartedAt);
  const onTime = timed.filter((r) => Math.abs(r.driveStartedAt!.getTime() - r.startsAt.getTime()) <= 5 * 60_000);

  const week = Array<number>(7).fill(0);
  for (const r of rows) {
    if (r.status === "cancelled") continue;
    const t = ist(r.startsAt);
    const day = Math.floor((Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) - weekStart) / 86_400_000);
    if (day >= 0 && day < 7) week[day]!++;
  }
  return {
    lessons: done.length,
    hours: Math.round(minutes / 6) / 10,
    onTimePct: timed.length ? Math.round((onTime.length / timed.length) * 100) : null,
    students: new Set(done.map((r) => r.studentId)).size,
    week,
    weekTotal: week.reduce((a, b) => a + b, 0),
    today,
  };
}
