import "server-only";
import { and, count, eq, inArray, or } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses, enrollments, leads, lessons, users, vehicles } from "@/db/schema";
import { formatDateTime } from "@/lib/format";
import { createInvoice } from "@/server/billing/invoices";
import { notify } from "@/server/notify";
import { closeGap, hasPickupPoint, placeCarLesson, placeScooterLesson, type NextTime } from "@/server/routing/place-lesson";
import { conflictMessage, findConflicts, type Conflict } from "./conflicts";
import { candidateInstructors, NO_FEMALE_INSTRUCTOR } from "./instructor-rules";
import { decideLessonKind } from "./lesson-kind";
import { isLateCancel } from "./rules";

export type LessonRow = typeof lessons.$inferSelect;
type LessonKind = LessonRow["kind"];

export type LessonResult = { ok: true; lesson: LessonRow; invoiceId?: string } | { ok: false; error: string; conflicts: Conflict[]; next?: NextTime[] };

const fail = (error: string, conflicts: Conflict[] = [], next?: NextTime[]): LessonResult => ({ ok: false, error, conflicts, ...(next ? { next } : {}) });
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

/** First woman instructor (the learner's own first) who is free for this lesson with this vehicle. */
async function freeFemaleInstructor(o: { startsAt: Date; durationMinutes: number; preferredId: string | null; vehicleId: string | null; excludeLessonId?: string }): Promise<string | null> {
  const db = await getDb();
  const people = await db.select({ id: users.id, gender: users.gender }).from(users).where(and(eq(users.role, "instructor"), eq(users.active, true)));
  for (const id of candidateInstructors({ preferredId: o.preferredId, wantsFemale: true, instructors: people })) {
    const conflicts = await findConflicts({ startsAt: o.startsAt, durationMinutes: o.durationMinutes, instructorId: id, vehicleId: o.vehicleId, excludeLessonId: o.excludeLessonId });
    if (!conflicts.length) return id;
  }
  return null;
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

  const explicitKind = input.kind && input.kind !== "course" ? input.kind : null;
  const needsVehicle = explicitKind !== "theory" && explicitKind !== "simulator";
  const durationMinutes = course.lessonMinutes;
  const pickupAddress = input.pickupAddress ?? enrollment.pickupAddress ?? null;
  const pickup = enrollment.pickupLat != null && enrollment.pickupLng != null ? { lat: enrollment.pickupLat, lng: enrollment.pickupLng } : null;

  const wantedInstructor = input.instructorId ?? enrollment.instructorId;
  let instructorId = wantedInstructor;
  let vehicleId = input.vehicleId ?? enrollment.vehicleId ?? null;
  let routeId: string | null = null;

  // A car lesson with a pickup joins a route (or starts one); a scooter lesson takes a running scooter at the school.
  const onRoute = needsVehicle && course.vehicleType === "car" && hasPickupPoint({ pickupAddress, pickupLat: pickup?.lat });
  const scooter = !onRoute && needsVehicle && course.vehicleType === "two_wheeler";
  const autoFemale = !input.instructorId && enrollment.wantsFemaleInstructor;
  if (onRoute) {
    if (input.vehicleId) {
      const [vehicle] = await db.select({ type: vehicles.type }).from(vehicles).where(eq(vehicles.id, input.vehicleId));
      if (!vehicle) return fail("Vehicle not found.");
      if (vehicle.type !== course.vehicleType) return fail("That vehicle does not match the course.");
    }
    const placed = await placeCarLesson({
      startsAt: input.startsAt,
      durationMinutes,
      pickup,
      learnerId: enrollment.studentId,
      instructorId: input.instructorId,
      vehicleId: input.vehicleId,
      preferredInstructorId: enrollment.instructorId,
      wantsFemale: enrollment.wantsFemaleInstructor,
    });
    if (!placed.ok) return fail(placed.error, placed.conflicts, placed.next);
    instructorId = placed.instructorId;
    vehicleId = placed.vehicleId;
    routeId = placed.routeId;
  } else {
    // Nobody chosen and the learner asked for a woman instructor: only a woman instructor will do (a scooter class picks one below).
    if (autoFemale && !scooter) {
      const picked = await freeFemaleInstructor({ startsAt: input.startsAt, durationMinutes, preferredId: enrollment.instructorId, vehicleId });
      if (!picked) return fail(NO_FEMALE_INSTRUCTOR);
      instructorId = picked;
    }
    if (!instructorId && !(autoFemale && scooter)) return fail("Pick an instructor.");
    if (vehicleId) {
      const [vehicle] = await db.select({ type: vehicles.type }).from(vehicles).where(eq(vehicles.id, vehicleId));
      if (!vehicle) return fail("Vehicle not found.");
      if (vehicle.type !== course.vehicleType) return fail("That vehicle does not match the course.");
    } else if (needsVehicle && course.vehicleType === "car") {
      return fail("Pick a vehicle.");
    }
  }
  if (!instructorId && !(autoFemale && scooter)) return fail("Pick an instructor.");
  if (instructorId && !(autoFemale && scooter)) {
    const [instructor] = await db.select({ role: users.role, active: users.active }).from(users).where(eq(users.id, instructorId));
    if (!instructor || instructor.role !== "instructor" || !instructor.active) return fail("That instructor is not available.");
  }

  if (scooter) {
    const placed = await placeScooterLesson({
      startsAt: input.startsAt,
      durationMinutes,
      instructorId: autoFemale ? null : instructorId,
      preferredInstructorId: enrollment.instructorId,
      wantsFemale: autoFemale,
      vehicleId,
    });
    if (!placed.ok) return fail(placed.error, placed.conflicts);
    vehicleId = placed.vehicleId;
    instructorId = placed.instructorId;
  } else if (!onRoute) {
    const conflicts = await findConflicts({ startsAt: input.startsAt, durationMinutes, instructorId: instructorId!, vehicleId });
    if (conflicts.length) return fail(conflictError(conflicts), conflicts);
  }

  if (!instructorId) return fail("Pick an instructor.");
  const decision = explicitKind ? null : decideLessonKind(course, await usedLessons(enrollment.id));
  const [lesson] = await db
    .insert(lessons)
    .values({
      enrollmentId: enrollment.id,
      instructorId,
      vehicleId,
      routeId,
      kind: explicitKind ?? decision!.kind,
      startsAt: input.startsAt,
      durationMinutes,
      pickupAddress,
      pickupLat: enrollment.pickupLat,
      pickupLng: enrollment.pickupLng,
      priceInr: decision?.priceInr ?? null,
    })
    .onConflictDoNothing()
    .returning();

  if (!lesson) return fail("That slot was just taken. Pick another time.");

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
    .select({
      lesson: lessons,
      studentId: enrollments.studentId,
      vehicleType: courses.vehicleType,
      /** The learner (or the trial lead) asked for a woman instructor. */
      wantsFemale: enrollments.wantsFemaleInstructor,
      leadWantsFemale: leads.wantsFemaleInstructor,
    })
    .from(lessons)
    .leftJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .leftJoin(courses, eq(courses.id, enrollments.courseId))
    .leftJoin(leads, eq(leads.id, lessons.leadId))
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
  let nextInstructor = instructorId ?? lesson.instructorId;
  let nextVehicle = vehicleId ?? lesson.vehicleId;
  let nextRoute: string | null = lesson.routeId;
  if (nextInstructor !== lesson.instructorId) {
    const [i] = await db.select({ role: users.role, active: users.active }).from(users).where(eq(users.id, nextInstructor));
    if (!i || i.role !== "instructor" || !i.active) return fail("That instructor is not available.");
  }
  if (nextVehicle && nextVehicle !== lesson.vehicleId && row.vehicleType) {
    const [v] = await db.select({ type: vehicles.type }).from(vehicles).where(eq(vehicles.id, nextVehicle));
    if (!v || v.type !== row.vehicleType) return fail("That vehicle does not match the course.");
  }

  const wantsFemale = !!(row.wantsFemale ?? row.leadWantsFemale);
  const autoFemale = !instructorId && wantsFemale;
  const carOnRoute = row.vehicleType === "car" && ["course", "extra", "refresher", "trial"].includes(lesson.kind) && (lesson.routeId !== null || hasPickupPoint(lesson));
  if (carOnRoute) {
    // A moved car lesson is placed again: it joins the route whose next turn is the new time, or starts a new one.
    const placed = await placeCarLesson({
      startsAt,
      durationMinutes: lesson.durationMinutes,
      pickup: lesson.pickupLat != null && lesson.pickupLng != null ? { lat: lesson.pickupLat, lng: lesson.pickupLng } : null,
      learnerId: row.studentId,
      instructorId,
      vehicleId,
      preferredInstructorId: lesson.instructorId,
      wantsFemale,
      excludeLessonId: lesson.id,
    });
    if (!placed.ok) return fail(placed.error, placed.conflicts, placed.next);
    nextInstructor = placed.instructorId;
    nextVehicle = placed.vehicleId;
    nextRoute = placed.routeId;
  } else if (row.vehicleType === "two_wheeler" && ["course", "extra", "refresher", "trial"].includes(lesson.kind)) {
    const scooter = await placeScooterLesson({
      startsAt,
      durationMinutes: lesson.durationMinutes,
      instructorId: autoFemale ? null : nextInstructor,
      preferredInstructorId: lesson.instructorId,
      wantsFemale: autoFemale,
      vehicleId: nextVehicle,
      excludeLessonId: lesson.id,
    });
    if (!scooter.ok) return fail(scooter.error, scooter.conflicts);
    nextVehicle = scooter.vehicleId;
    nextInstructor = scooter.instructorId;
  } else if (autoFemale) {
    const picked = await freeFemaleInstructor({ startsAt, durationMinutes: lesson.durationMinutes, preferredId: lesson.instructorId, vehicleId: nextVehicle, excludeLessonId: lesson.id });
    if (!picked) return fail(NO_FEMALE_INSTRUCTOR);
    nextInstructor = picked;
  } else {
    const conflicts = await findConflicts({
      startsAt,
      durationMinutes: lesson.durationMinutes,
      instructorId: nextInstructor,
      vehicleId: nextVehicle,
      excludeLessonId: lesson.id,
    });
    if (conflicts.length) return fail(conflictError(conflicts), conflicts);
  }

  const [updated] = await db
    .update(lessons)
    .set({ startsAt, instructorId: nextInstructor, vehicleId: nextVehicle, routeId: nextRoute, reminderSentAt: null })
    .where(and(eq(lessons.id, lesson.id), eq(lessons.status, "scheduled"), eq(lessons.startsAt, lesson.startsAt)))
    .returning()
    .catch((error: unknown) => {
      // PostgreSQL exclusion violation if another request just reserved the car or instructor.
      const cause = error instanceof Error ? error.cause : undefined;
      if ([cause, error].some(e => typeof e === "object" && e !== null && "code" in e && e.code === "23P01")) return [];
      throw error;
    });
  if (!updated) return fail("The lesson or slot just changed. Refresh and pick another time.");
  // Leaving a planned route closes the gap it left (staying on the same route keeps the other turns where they are).
  if (lesson.routeId && lesson.routeId !== nextRoute) await closeGap(lesson.routeId, lesson);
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
  await closeGap(row.lesson.routeId, row.lesson, now);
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
  if (status === "no_show") await closeGap(row.lesson.routeId, row.lesson);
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
