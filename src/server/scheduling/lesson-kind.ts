/** Decides what kind of lesson a new booking is, and what (if anything) it costs. Pure. */

export type CourseTerms = { lessonCount: number | null; priceInr: number; extraLessonPriceInr: number };

export type KindDecision =
  | { kind: "course"; priceInr: null; invoiceCategory: null }
  | { kind: "extra"; priceInr: number; invoiceCategory: "extra_lesson" }
  | { kind: "refresher"; priceInr: number; invoiceCategory: "refresher" };

/**
 * `used` = lessons that already count against the course: completed + scheduled + late cancellations.
 * Pay-per-lesson courses (Refresher, no lesson count) are always charged at the course price.
 */
export function decideLessonKind(course: CourseTerms, used: number): KindDecision {
  if (course.lessonCount === null) return { kind: "refresher", priceInr: course.priceInr, invoiceCategory: "refresher" };
  if (used >= course.lessonCount) return { kind: "extra", priceInr: course.extraLessonPriceInr, invoiceCategory: "extra_lesson" };
  return { kind: "course", priceInr: null, invoiceCategory: null };
}
