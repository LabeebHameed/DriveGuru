"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/server/auth/session";
import { bookLesson, cancelLesson, completeLesson, markNoShow, moveLesson, type LessonResult } from "@/server/scheduling/booking";
import { rerouteVehicle } from "@/server/routing/reroute";
import { reassignInstructor, reassignVehicle, type ReassignResult } from "@/server/scheduling/reassign";
import { sendDayBeforeReminders } from "@/server/scheduling/reminders";
import { parseYmd } from "@/server/scheduling/slot-grid";
import { formatDateTime } from "@/lib/format";

export type ActionState = { ok?: boolean; message?: string };

const refresh = () => revalidatePath("/admin/schedule");
const blank = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : undefined);
const outcome = (r: LessonResult, done: string): ActionState => (r.ok ? { ok: true, message: done } : { ok: false, message: r.error });

const bookSchema = z.object({
  enrollmentId: z.uuid("Pick a learner."),
  date: z.string().refine((s) => parseYmd(s), "Pick a date."),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Pick a time."),
  instructorId: z.uuid().optional(),
  vehicleId: z.uuid().optional(),
});

export async function bookLessonAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const parsed = bookSchema.safeParse({
    enrollmentId: blank(formData.get("enrollmentId")),
    date: blank(formData.get("date")),
    time: blank(formData.get("time")),
    instructorId: blank(formData.get("instructorId")),
    vehicleId: blank(formData.get("vehicleId")),
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the form." };
  const { date, time, ...rest } = parsed.data;
  const startsAt = new Date(`${date}T${time}`);
  const result = await bookLesson({ ...rest, startsAt });
  refresh();
  return outcome(result, `Booked for ${formatDateTime(startsAt)}${result.ok && result.invoiceId ? " (invoice raised)" : ""}.`);
}

const lessonSchema = z.object({
  lessonId: z.uuid(),
  intent: z.enum(["move", "cancel", "complete", "no_show"]),
  startsAt: z.string().optional(),
});

/** Move / cancel / complete / no-show, chosen by the submit button's `intent`. */
export async function lessonAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const parsed = lessonSchema.safeParse({ lessonId: formData.get("lessonId"), intent: formData.get("intent"), startsAt: blank(formData.get("startsAt")) });
  if (!parsed.success) return { ok: false, message: "Something went wrong." };
  const { lessonId, intent, startsAt } = parsed.data;
  let result: LessonResult;
  if (intent === "move") {
    const when = startsAt ? new Date(startsAt) : null;
    if (!when || Number.isNaN(when.getTime())) return { ok: false, message: "Pick the new date and time." };
    result = await moveLesson(lessonId, when);
  } else if (intent === "cancel") result = await cancelLesson(lessonId, "admin");
  else if (intent === "complete") result = await completeLesson(lessonId);
  else result = await markNoShow(lessonId);
  refresh();
  return outcome(result, { move: startsAt ? `Lesson moved to ${formatDateTime(new Date(startsAt))}.` : "Lesson moved.", cancel: "Lesson cancelled.", complete: "Marked complete.", no_show: "Marked no-show." }[intent]);
}

const describeReassign = (r: ReassignResult, what: string): ActionState => ({
  ok: r.unresolved.length === 0,
  message:
    `Moved ${r.moved} lesson${r.moved === 1 ? "" : "s"}.` +
    (r.unresolved.length ? ` No ${what} free for: ${r.unresolved.map((u) => `${u.student} at ${formatDateTime(u.startsAt)}`).join("; ")}.` : ""),
});

const reassignSchema = z.object({ kind: z.enum(["instructor", "vehicle"]), id: z.uuid(), date: z.string().refine((s) => parseYmd(s)) });

export async function reassignAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("admin");
  const parsed = reassignSchema.safeParse({ kind: formData.get("kind"), id: formData.get("id"), date: formData.get("date") });
  if (!parsed.success) return { ok: false, message: "Something went wrong." };
  const day = parseYmd(parsed.data.date)!;
  let result: ReassignResult;
  if (parsed.data.kind === "instructor") result = await reassignInstructor(parsed.data.id, day);
  else {
    // Routes and scooter classes are re-planned as a whole; lessons that are not on a route move one by one.
    const from = new Date(Math.max(day.getTime(), Date.now()));
    const planned = await rerouteVehicle(parsed.data.id, from);
    const loose = await reassignVehicle(parsed.data.id, day);
    result = { moved: planned.lessonsMoved + loose.moved, unresolved: loose.unresolved };
    if (planned.needsRebooking) result.unresolved = [...loose.unresolved, ...Array.from({ length: planned.needsRebooking }, () => ({ lessonId: "", startsAt: day, student: "a learner (see Routes: needs a new slot)" }))];
  }
  refresh();
  return describeReassign(result, parsed.data.kind);
}

export async function sendRemindersAction(): Promise<ActionState> {
  await requireRole("admin");
  const { sent } = await sendDayBeforeReminders(new Date());
  refresh();
  return { ok: true, message: sent ? `Sent ${sent} reminder${sent === 1 ? "" : "s"}.` : "No reminders to send." };
}
