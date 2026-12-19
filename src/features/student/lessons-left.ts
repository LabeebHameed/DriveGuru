export type LessonsLeft = {
  total: number | null;
  done: number;
  /** Null for pay-per-lesson courses (no fixed lesson count). */
  left: number | null;
};

/**
 * Count-down for a course: lessonCount minus the lessons used, never below zero.
 * `done` is the completed count; `used` also includes late cancellations and no-shows (defaults to `done`).
 */
export function lessonsLeft(lessonCount: number | null, completed: number, used = completed): LessonsLeft {
  if (lessonCount === null) return { total: null, done: completed, left: null };
  return { total: lessonCount, done: completed, left: Math.max(0, lessonCount - used) };
}

export type UsageRow = { status: string; lateCancel: boolean };

/**
 * Lessons that count against the course, the way the server counts them (see getStudentProgress):
 * completed, cancelled less than 3 hours before the start, and no-shows.
 */
export function countUsed(rows: UsageRow[]) {
  const completed = rows.filter((l) => l.status === "completed").length;
  const lateCancelled = rows.filter((l) => l.status === "cancelled" && l.lateCancel).length;
  const noShows = rows.filter((l) => l.status === "no_show").length;
  return { completed, lateCancelled, noShows, used: completed + lateCancelled + noShows };
}

/** The "1 late cancel counted" line for the progress card; empty when nothing extra was counted. */
export function usageNote(lateCancelled: number, noShows: number): string {
  const parts = [
    lateCancelled > 0 && `${lateCancelled} late cancel${lateCancelled === 1 ? "" : "s"}`,
    noShows > 0 && `${noShows} no-show${noShows === 1 ? "" : "s"}`,
  ].filter(Boolean);
  return parts.length ? `${parts.join(" and ")} counted` : "";
}
