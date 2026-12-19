/** Who may teach a learner, and which conflicts are about the instructor (pure, no DB). */
import type { Conflict } from "./conflicts";

export const NO_FEMALE_INSTRUCTOR = "No woman instructor is free at that time.";

export const isFemale = (gender: string | null | undefined) => gender === "female";

/** The one rule for "asks for a woman instructor": the instructor's gender must be female. */
export const instructorAllowed = (wantsFemale: boolean | null | undefined, gender: string | null | undefined) => !wantsFemale || isFemale(gender);

/**
 * Instructors to try, best first, when a lesson is booked or moved.
 * An explicit choice (admin or API) is the only candidate. Otherwise the learner's own instructor when they have no
 * preference, or every woman instructor (their own first) when they asked for one.
 */
export function candidateInstructors(o: {
  explicitId?: string | null;
  preferredId?: string | null;
  wantsFemale?: boolean | null;
  instructors: { id: string; gender: string | null }[];
}): string[] {
  if (o.explicitId) return [o.explicitId];
  if (!o.wantsFemale) return o.preferredId ? [o.preferredId] : [];
  return o.instructors
    .filter((i) => isFemale(i.gender))
    .map((i) => i.id)
    .sort((a, b) => Number(b === o.preferredId) - Number(a === o.preferredId) || a.localeCompare(b));
}

const INSTRUCTOR_KINDS: Conflict["kind"][] = ["instructor_busy", "instructor_on_leave", "outside_shift"];

/** True when the conflict list means this instructor cannot take the lesson (busy, on leave, off shift). */
export const instructorBlocked = (conflicts: Conflict[]) => conflicts.some((c) => INSTRUCTOR_KINDS.includes(c.kind));

/**
 * Conflicts that stop a lesson being moved onto another car or route during a re-plan.
 * Clashes with lessons the plan has not applied yet are not real (they are about to move too).
 * Hours, shift and leave only matter when the instructor changes: an unchanged lesson keeps whatever it already had.
 */
export function blockingConflicts(conflicts: Conflict[], o: { instructorChanged: boolean; pendingLessonIds: Set<string> }): Conflict[] {
  return conflicts.filter((c) => {
    if (c.kind === "instructor_busy" || c.kind === "vehicle_busy") return !o.pendingLessonIds.has(c.lessonId);
    if (c.kind === "vehicle_unavailable") return true;
    return o.instructorChanged;
  });
}
