export type LessonsLeft = {
  total: number | null;
  done: number;
  /** Null for pay-per-lesson courses (no fixed lesson count). */
  left: number | null;
};

/** Count-down for a course: lessonCount minus completed lessons, never below zero. */
export function lessonsLeft(lessonCount: number | null, completed: number): LessonsLeft {
  if (lessonCount === null) return { total: null, done: completed, left: null };
  return { total: lessonCount, done: completed, left: Math.max(0, lessonCount - completed) };
}
