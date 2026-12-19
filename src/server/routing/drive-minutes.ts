import { actualDriveMinutes, NON_ROAD_KINDS, type RouteLesson } from "./route";

/** What a learner's drive minutes are worked out from. */
export type DriveLesson = Pick<RouteLesson, "kind" | "status" | "durationMinutes" | "driveStartedAt" | "driveEndedAt">;

const isDrive = (l: DriveLesson) => !NON_ROAD_KINDS.includes(l.kind);

/** Minutes a lesson counts for: what was logged at the wheel, else the booked minutes. */
export const countedMinutes = (l: Pick<DriveLesson, "durationMinutes" | "driveStartedAt" | "driveEndedAt">) => actualDriveMinutes(l) ?? l.durationMinutes;

/**
 * Today's drive minutes for one learner: `planned` is every booked drive of the day that was not cancelled,
 * `actual` is what the finished turns logged (null until one has ended).
 */
export function todayDriveMinutes(lessons: DriveLesson[]): { planned: number; actual: number | null } {
  const mine = lessons.filter((l) => isDrive(l) && l.status !== "cancelled");
  const logged = mine.map(actualDriveMinutes).filter((m): m is number => m !== null);
  return { planned: mine.reduce((t, l) => t + l.durationMinutes, 0), actual: logged.length ? logged.reduce((t, m) => t + m, 0) : null };
}

/** Course drive minutes: `done` over completed drives (logged minutes where there are any), `total` = lessons x lesson length (null for pay-as-you-go). */
export function courseDriveMinutes(lessons: DriveLesson[], course: { lessonCount: number | null; lessonMinutes: number }): { done: number; total: number | null } {
  const done = lessons.filter((l) => isDrive(l) && l.status === "completed").reduce((t, l) => t + countedMinutes(l), 0);
  return { done, total: course.lessonCount === null ? null : course.lessonCount * course.lessonMinutes };
}
