import { computeInvoice, type Line } from "@/server/billing/gst";
import { learnerLicenceDates } from "@/server/licence/dates";
import { PRACTICE_PASS_PCT, READY_STREAK, SKILLS } from "@/server/domain/skills";
import { effectiveStage, STAGES, type Stage } from "@/features/admin/licence/stages";

/** Documents every learner must have on file before the RTO paperwork. */
export const REQUIRED_DOCS = ["id_proof", "address_proof", "photo"] as const;
export const DOC_LABELS: Record<string, string> = {
  id_proof: "ID proof",
  address_proof: "Address proof",
  photo: "Photo",
  learner_licence: "Learner's licence",
  medical_certificate: "Medical certificate",
  other: "Other",
};

export function documentsStatus(docs: { type: string }[]) {
  const have = new Set(docs.map((d) => d.type));
  const missing = REQUIRED_DOCS.filter((t) => !have.has(t));
  return { complete: missing.length === 0, missing };
}

/** Lessons used up from a course: completed, plus cancellations made too late (kind "course" only). */
export function countLessonsUsed(rows: { kind: string; status: string; lateCancel: boolean }[]): number {
  return rows.filter((l) => l.kind === "course" && (l.status === "completed" || (l.status === "cancelled" && l.lateCancel))).length;
}

export const balanceDue = (invoicedInr: number, paidInr: number) => Math.max(0, invoicedInr - paidInr);

export const pct = (score: number, total: number) => (total > 0 ? Math.round((score / total) * 100) : 0);

/** Ready for the real LL test: the last READY_STREAK practice tests all pass. */
export function readyForTest(tests: { score: number; total: number; takenAt: Date }[]): boolean {
  const recent = [...tests].sort((a, b) => b.takenAt.getTime() - a.takenAt.getTime()).slice(0, READY_STREAK);
  return recent.length >= READY_STREAK && recent.every((t) => pct(t.score, t.total) >= PRACTICE_PASS_PCT);
}

export type SkillSummary = { key: string; label: string; average: number; latest: number; count: number };

/** Per-skill average and latest rating from lesson notes (any order). Skills never rated are left out. */
export function summariseSkills(notes: { createdAt: Date; skills: Record<string, number> }[]): SkillSummary[] {
  const sorted = [...notes].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const out: SkillSummary[] = [];
  for (const [key, label] of Object.entries(SKILLS)) {
    const ratings = sorted.map((n) => n.skills[key]).filter((v): v is number => typeof v === "number");
    if (!ratings.length) continue;
    const average = Math.round((ratings.reduce((s, v) => s + v, 0) / ratings.length) * 10) / 10;
    out.push({ key, label, average, latest: ratings[ratings.length - 1]!, count: ratings.length });
  }
  return out;
}

/** The skills worth a nudge: average under 3, weakest first (at most 3). */
export function weakestSkills(summary: SkillSummary[]): string[] {
  return [...summary]
    .filter((s) => s.average < 3)
    .sort((a, b) => a.average - b.average)
    .slice(0, 3)
    .map((s) => s.key);
}

export type CourseForBilling = { name: string; priceInr: number; govtFeeInr: number; lessonCount: number | null };

/** Pay-per-lesson courses (Refresher) have no fixed lesson count: the fee is per lesson. */
export const isPerLesson = (course: Pick<CourseForBilling, "lessonCount">) => course.lessonCount === null;

/** Invoice lines for a new enrolment. The licence service is part of the course price; govt fees pass through. */
export function enrolmentInvoiceLines(course: CourseForBilling, lessons = 1): Line[] {
  const lines: Line[] = isPerLesson(course)
    ? [{ description: `${course.name} (${lessons} lessons)`, category: "refresher", quantity: Math.max(1, lessons), unitPriceInr: course.priceInr }]
    : [{ description: course.name, category: "course_fee", quantity: 1, unitPriceInr: course.priceInr }];
  if (course.govtFeeInr > 0) lines.push({ description: "Government (RTO) fees", category: "govt_fee", quantity: 1, unitPriceInr: course.govtFeeInr });
  return lines;
}

export const enrolmentTotal = (course: CourseForBilling, lessons = 1) => computeInvoice(enrolmentInvoiceLines(course, lessons)).totalInr;

/** Half on joining is the common arrangement. */
export const halfOf = (totalInr: number) => Math.round(totalInr / 2);

/** Starting licence case for a new learner: docs pending, or LL issued when they already hold one. */
export function initialLicenceCase(input: { hasLearnerLicence: boolean; llIssuedOn?: string; llNumber?: string }) {
  if (input.hasLearnerLicence && input.llIssuedOn) {
    return { stage: "ll_issued" as const, llNumber: input.llNumber ?? null, llIssuedOn: input.llIssuedOn, ...learnerLicenceDates(input.llIssuedOn) };
  }
  return { stage: "docs_pending" as const, llNumber: null, llIssuedOn: null, llExpiresOn: null, testEligibleFrom: null };
}

export const STAGE_LABELS: Record<string, string> = {
  docs_pending: "Docs pending",
  docs_collected: "Docs collected",
  ll_applied: "LL applied",
  ll_issued: "LL issued",
  test_booked: "Test booked",
  test_failed: "Test failed",
  test_passed: "Test passed",
  dl_issued: "DL issued",
};

export type LearnerState = "active" | "completed" | "inactive";

/** Where a learner sits in the school: still learning, finished their course, or switched off / cancelled. */
export function learnerState(active: boolean, enrolmentStatuses: string[]): LearnerState {
  if (!active) return "inactive";
  if (enrolmentStatuses.includes("active")) return "active";
  if (enrolmentStatuses.includes("completed")) return "completed";
  return enrolmentStatuses.length === 0 ? "active" : "inactive";
}

/** The `?status=` views of the Students page. "enquiries" lists leads, "dues" learners who owe money. */
export const STUDENT_VIEWS = ["active", "enquiries", "completed", "dues", "all"] as const;
export type StudentView = (typeof STUDENT_VIEWS)[number];
export const STUDENT_VIEW_LABELS: Record<StudentView, string> = { active: "Active", enquiries: "Enquiries", completed: "Completed", dues: "Has dues", all: "All" };

export const parseStudentView = (v: unknown): StudentView => ((STUDENT_VIEWS as readonly unknown[]).includes(v) ? (v as StudentView) : "active");

/** Does a learner belong in the given view? (The "enquiries" view never lists learners.) */
export function inStudentView(view: StudentView, row: { state: LearnerState; balanceInr: number }): boolean {
  if (view === "all") return true;
  if (view === "dues") return row.balanceInr > 0;
  if (view === "enquiries") return false;
  return row.state === view;
}

/** The `?stage=` filter of the Students page: one licence stage, or "ready" for learners ready for the real test. */
export type StageFilter = Stage | "ready";

export const parseStageFilter = (v: unknown): StageFilter | null => (v === "ready" || (STAGES as readonly unknown[]).includes(v) ? (v as StageFilter) : null);

/** The learner's licence stage as the school sees it (documents on file count as "docs collected"). */
export const learnerStage = (row: { licenceStage: string | null; documents: { complete: boolean } }): Stage => effectiveStage(row.licenceStage as Stage | null, row.documents.complete);

/** Does a learner match the stage filter? No filter matches everyone. */
export function inStageFilter(filter: StageFilter | null, row: { licenceStage: string | null; documents: { complete: boolean }; ready: boolean }): boolean {
  if (!filter) return true;
  return filter === "ready" ? row.ready : learnerStage(row) === filter;
}
