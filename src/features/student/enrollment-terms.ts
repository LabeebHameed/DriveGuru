import { formatInr } from "@/lib/format";

export type TermsCourse = {
  courseName: string;
  minutes: number;
  lessonCount: number | null;
  priceInr: number;
  extraLessonPriceInr: number;
  simulatorSessions: number;
  includesPickup: boolean;
  includesTheory: boolean;
  includesLicence: boolean;
  govtFeeInr: number;
};

/** The short enrollment agreement the learner signs on their phone, built from the course. */
export function enrollmentTerms(course: TermsCourse): { heading: string; text: string }[] {
  const payg = course.lessonCount === null;
  const includes = [
    course.includesPickup && "pick-up from your address",
    course.simulatorSessions > 0 && `${course.simulatorSessions} simulator session${course.simulatorSessions === 1 ? "" : "s"}`,
    course.includesTheory && "theory classes",
    course.includesLicence && "licence help and RTO test booking",
  ].filter(Boolean);
  return [
    { heading: "Course", text: course.courseName },
    {
      heading: "Fee",
      text: payg
        ? `${formatInr(course.priceInr)} per lesson, invoiced when you book. No fixed lesson count.`
        : `${formatInr(course.priceInr)} before GST${course.govtFeeInr > 0 ? `, plus ${formatInr(course.govtFeeInr)} government (RTO) fees collected on your behalf` : ""}.`,
    },
    {
      heading: "Lessons",
      text: payg
        ? `Each lesson is ${course.minutes} minutes.`
        : `${course.lessonCount} lessons of ${course.minutes} minutes${includes.length ? `, including ${includes.join(", ")}` : ""}. Extra lessons after the course cost ${formatInr(course.extraLessonPriceInr)} each.`,
    },
    {
      heading: "School rules",
      text: "Cancel or move a lesson at least 3 hours before it starts. A lesson cancelled later, or missed, still counts as taken. Carry your learner's licence to every lesson and follow your instructor's directions. Lessons begin only with a valid licence and a confirmed pickup check-in.",
    },
  ];
}
