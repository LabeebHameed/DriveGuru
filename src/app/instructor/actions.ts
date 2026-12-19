"use server";

import { sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { lessonNotes } from "@/db/schema";
import { getStudentProgress } from "@/app/api/_lib/progress";
import { lessonOwner } from "@/app/api/_lib/lessons";
import { notesInput, needsWorkText, type NotesInput } from "@/features/instructor/notes";
import { requireRole } from "@/server/auth/session";
import { completeLesson } from "@/server/scheduling/booking";

export type Glance = { done: number; total: number | null; needsWork: string; lastRemark: string | null };

/**
 * Save the notes for one of the instructor's lessons. Same rules as POST /api/lessons/[id]/notes:
 * the lesson is completed only if it is still scheduled, so ending a session first (which completes it)
 * and saving notes after never completes twice. Skills are merged into what the driving-profile ratings already stored.
 */
export async function saveNotes(lessonId: string, input: NotesInput): Promise<string> {
  const { sub } = await requireRole("instructor");
  const parsed = notesInput.safeParse(input);
  if (!parsed.success) return "Check the ratings and try again.";
  const owner = await lessonOwner(lessonId);
  if (!owner || owner.instructorId !== sub) return "Lesson not found.";
  if (owner.status === "cancelled") return "A cancelled lesson cannot have notes.";
  const db = await getDb();
  const values = { skills: parsed.data.skills as Record<string, number>, overall: parsed.data.overall, remarks: parsed.data.remarks || null };
  await db.insert(lessonNotes).values({ lessonId, instructorId: owner.instructorId, ...values }).onConflictDoUpdate({ target: lessonNotes.lessonId, set: { ...values, skills: sql`${lessonNotes.skills} || excluded.skills` } });
  if (owner.status === "scheduled") await completeLesson(lessonId);
  revalidatePath("/instructor");
  return "";
}

/** The learner's progress at a glance for a lesson on this instructor's route (the learner may normally belong to another instructor). */
export async function learnerGlance(lessonId: string): Promise<Glance | null> {
  const { sub } = await requireRole("instructor");
  const owner = await lessonOwner(lessonId);
  if (!owner?.studentId || owner.instructorId !== sub) return null;
  const progress = await getStudentProgress(owner.studentId);
  if (!progress) return null;
  return {
    done: progress.lessons.done,
    total: progress.lessons.total,
    needsWork: needsWorkText(progress.skills),
    lastRemark: progress.recentNotes.find((n) => n.remarks)?.remarks ?? null,
  };
}
