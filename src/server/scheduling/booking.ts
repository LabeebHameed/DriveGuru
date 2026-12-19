import "server-only";
import { and, count, eq, inArray, or } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses, enrollments, lessons, users, vehicles } from "@/db/schema";
import { formatDateTime } from "@/lib/format";
import { createInvoice } from "@/server/billing/invoices";
import { notify } from "@/server/notify";
import { conflictMessage, findConflicts, type Conflict } from "./conflicts";
import { decideLessonKind } from "./lesson-kind";
import { isLateCancel } from "./rules";

export type LessonRow = typeof lessons.$inferSelect;
type LessonKind = LessonRow["kind"];

export type LessonResult = { ok: true; lesson: LessonRow; invoiceId?: string } | { ok: false; error: string; conflicts: Conflict[] };

const fail = (error: string, conflicts: Conflict[] = []): LessonResult => ({ ok: false, error, conflicts });
const conflictError = (conflicts: Conflict[]) => [...new Set(conflicts.map((c) => conflictMessage[c.kind]))].join(" ");

export type BookInput = {
  enrollmentId: string;
  instructorId?: string | null;
  vehicleId?: string | null;
  startsAt: Date;
  kind?: LessonKind;
  pickupAddress?: string | null;
};

/** Lessons that already count against the course: completed, scheduled, no-shows and late cancellations. */
async function usedLessons(enrollmentId: string): Promise<number> {
  const db = await getDb();
  const [row] = await db
    .select({ n: count() })
    .from(lessons)
    .where(
      and(
        eq(lessons.enrollmentId, enrollmentId),
        inArray(lessons.kind, ["course", "extra"]),
        or(inArray(lessons.status, ["scheduled", "completed", "no_show"]), and(eq(lessons.status, "cancelled"), eq(lessons.lateCancel, true))),
      ),
    );
  return row?.n ?? 0;
}

/** Tell the learner and the instructor about a change to a lesson. */
async function tell(lesson: LessonRow, studentId: string | null, msg: { kind: Parameters<typeof notify>[1]["kind"]; title: string; body: string }) {
  if (studentId) await notify(studentId, { ...msg, href: `/student` });
  await notify(lesson.instructorId, { ...msg, href: `/instructor` });
}

/** Book a lesson for an enrollment. Defaults come from the enrollment; the conflict rule always runs. */
export async function bookLesson(input: BookInput): Promise<LessonResult> {
  const db = await getDb();
  const [row] = await db
    .select({ enrollment: enrollments, course: courses })
    .from(enrollments)
    .innerJoin(courses, eq(courses.id, enrollments.courseId))
    .where(eq(enrollments.id, input.enrollmentId));
  if (!row) return fail("Enrollment not found.");
  const { enrollment, course } = row;
  if (enrollment.status !== "active") return fail("This enrollment is not active.");

  const instructorId = input.instructorId ?? enrollment.instructorId;
  if (!instructorId) return fail("Pick an instructor.");
  const [instructor] = await db.select({ role: users.role, active: users.active }).from(users).where(eq(users.id, instructorId));
  if (!instructor || instructor.role !== "instructor" || !instructor.active) return fail("That instructor is not available.");

  const explicitKind = input.kind && input.kind !== "course" ? input.kind : null;
  const needsVehicle = explicitKind !== "theory" && explicitKind !== "simulator";
  const vehicleId = input.vehicleId ?? enrollment.vehicleId ?? null;
  if (vehicleId) {
    const [vehicle] = await db.select({ type: vehicles.type }).from(vehicles).where(eq(vehicles.id, vehicleId));
    if (!vehicle) return fail("Vehicle not found.");
    if (vehicle.type !== course.vehicleType) return fail("That vehicle does not match the course.");
  } else if (needsVehicle) {
    return fail("Pick a vehicle.");
  }

  const durationMinutes = course.lessonMinutes;
  const conflicts = await findConflicts({ startsAt: input.startsAt, durationMinutes, instructorId, vehicleId });
  if (conflicts.length) return fail(conflictError(conflicts), conflicts);

  const decision = explicitKind ? null : decideLessonKind(course, await usedLessons(enrollment.id));
  const [lesson] = await db
    .insert(lessons)
    .values({
      enrollmentId: enrollment.id,
      instructorId,
      vehicleId,
      kind: explicitKind ?? decision!.kind,
      startsAt: input.startsAt,
      durationMinutes,
      pickupAddress: input.pickupAddress ?? enrollment.pickupAddress ?? null,
      priceInr: decision?.priceInr ?? null,
    })
    .returning();

  let invoiceId: string | undefined;
  if (decision?.invoiceCategory) {
    const invoice = await createInvoice({
      studentId: enrollment.studentId,
      enrollmentId: enrollment.id,
      lines: [
        {
          description: `${decision.kind === "refresher" ? "Refresher lesson" : "Extra lesson"} on ${formatDateTime(input.startsAt)}`,
          category: decision.invoiceCategory,
          quantity: 1,
          unitPriceInr: decision.priceInr,
        },
      ],
    });
    invoiceId = invoice.id;
  }

  await tell(lesson!, enrollment.studentId, {
    kind: "general",
    title: "Lesson booked",
    body: `${course.name} lesson on ${formatDateTime(input.startsAt)}.`,
  });
  return { ok: true, lesson: lesson!, invoiceId };
}

/** Lesson plus who it belongs to. */
async function loadLesson(lessonId: string) {
  const db = await getDb();
  const [row] = await db
    .select({ lesson: lessons, studentId: enrollments.studentId, vehicleType: courses.vehicleType })
    .from(lessons)
    .leftJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .leftJoin(courses, eq(courses.id, enrollments.courseId))
    .where(eq(lessons.id, lessonId));
  return row ?? null;
}

/** Move a scheduled lesson to a new time (and optionally a new instructor or vehicle). */
export async function moveLesson(lessonId: string, startsAt: Date, instructorId?: string | null, vehicleId?: string | null): Promise<LessonResult> {
  const row = await loadLesson(lessonId);
  if (!row) return fail("Lesson not found.");
  const { lesson } = row;
  if (lesson.status !== "scheduled") return fail("Only scheduled lessons can be moved.");

  const db = await getDb();
  const nextInstructor = instructorId ?? lesson.instructorId;
  const nextVehicle = vehicleId ?? lesson.vehicleId;
  if (nextInstructor !== lesson.instructorId) {
    const [i] = await db.select({ role: users.role, active: users.active }).from(users).where(eq(users.id, nextInstructor));
    if (!i || i.role !== "instructor" || !i.active) return fail("That instructor is not available.");
  }
  if (nextVehicle && nextVehicle !== lesson.vehicleId && row.vehicleType) {
    const [v] = await db.select({ type: vehicles.type }).from(vehicles).where(eq(vehicles.id, nextVehicle));
    if (!v || v.type !== row.vehicleType) return fail("That vehicle does not match the course.");
  }

  const conflicts = await findConflicts({
    startsAt,
    durationMinutes: lesson.durationMinutes,
    instructorId: nextInstructor,
    vehicleId: nextVehicle,
    excludeLessonId: lesson.id,
  });
  if (conflicts.length) return fail(conflictError(conflicts), conflicts);

  const [updated] = await db
    .update(lessons)
    .set({ startsAt, instructorId: nextInstructor, vehicleId: nextVehicle, reminderSentAt: null })
    .where(eq(lessons.id, lesson.id))
    .returning();
  await tell(updated!, row.studentId, { kind: "lesson_moved", title: "Lesson moved", body: `Your lesson is now on ${formatDateTime(startsAt)}.` });
  if (nextInstructor !== lesson.instructorId) {
    await notify(lesson.instructorId, { kind: "lesson_moved", title: "Lesson moved", body: `A lesson on ${formatDateTime(lesson.startsAt)} was reassigned.`, href: "/instructor" });
  }
  return { ok: true, lesson: updated! };
}

/**
 * Cancel a scheduled lesson. A learner (or admin on their behalf) cancelling under 3 hours before the start
 * is a late cancel and still counts against the course; an instructor cancelling never does.
 */
export async function cancelLesson(lessonId: string, by: "student" | "instructor" | "admin"): Promise<LessonResult> {
  const row = await loadLesson(lessonId);
  if (!row) return fail("Lesson not found.");
  if (row.lesson.status !== "scheduled") return fail("Only scheduled lessons can be cancelled.");
  const now = new Date();
  const lateCancel = by !== "instructor" && isLateCancel(row.lesson.startsAt, now);

  const db = await getDb();
  const [updated] = await db.update(lessons).set({ status: "cancelled", cancelledAt: now, lateCancel }).where(eq(lessons.id, lessonId)).returning();
  await tell(updated!, row.studentId, {
    kind: "lesson_cancelled",
    title: "Lesson cancelled",
    body: `The lesson on ${formatDateTime(updated!.startsAt)} was cancelled${lateCancel ? " late, so it still counts toward your course" : ""}.`,
  });
  return { ok: true, lesson: updated! };
}

async function finish(lessonId: string, status: "completed" | "no_show"): Promise<LessonResult> {
  const row = await loadLesson(lessonId);
  if (!row) return fail("Lesson not found.");
  if (row.lesson.status !== "scheduled") return fail("Only scheduled lessons can be updated.");
  const db = await getDb();
  const [updated] = await db.update(lessons).set({ status }).where(eq(lessons.id, lessonId)).returning();
  await tell(updated!, row.studentId, {
    kind: "general",
    title: status === "completed" ? "Lesson completed" : "Lesson missed",
    body:
      status === "completed"
        ? `Your lesson on ${formatDateTime(updated!.startsAt)} is marked complete.`
        : `You were marked as a no-show for the lesson on ${formatDateTime(updated!.startsAt)}. It still counts toward your course.`,
  });
  return { ok: true, lesson: updated! };
}

export const completeLesson = (lessonId: string) => finish(lessonId, "completed");
export const markNoShow = (lessonId: string) => finish(lessonId, "no_show");
