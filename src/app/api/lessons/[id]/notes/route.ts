import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { lessonNotes, lessons } from "@/db/schema";
import { apiAuth, jsonError } from "@/server/auth/api";
import { notesInput as body } from "@/features/instructor/notes";
import { completeLesson } from "@/server/scheduling/booking";
import { readJson, uuid } from "../../../_lib/http";
import { lessonOwner } from "../../../_lib/lessons";

export const dynamic = "force-dynamic";

/** Save the instructor's notes for a lesson and mark it completed. Safe to call again to edit the notes. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiAuth(["instructor", "admin"]);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!uuid.safeParse(id).success) return jsonError("Lesson not found.", 404);
  const input = await readJson(req, body);
  if (input instanceof Response) return input;

  const owner = await lessonOwner(id);
  if (!owner || (auth.role === "instructor" && owner.instructorId !== auth.sub)) return jsonError("Lesson not found.", 404);
  if (owner.status === "cancelled") return jsonError("A cancelled lesson cannot have notes.");

  const db = await getDb();
  const values = { skills: input.skills as Record<string, number>, overall: input.overall, remarks: input.remarks ?? null };
  const [note] = await db
    .insert(lessonNotes)
    .values({ lessonId: id, instructorId: owner.instructorId, ...values })
    .onConflictDoUpdate({ target: lessonNotes.lessonId, set: { ...values, skills: sql`${lessonNotes.skills} || excluded.skills` } })
    .returning();
  if (owner.status === "scheduled") await completeLesson(id);
  const [lesson] = await db.select({ id: lessons.id, status: lessons.status }).from(lessons).where(eq(lessons.id, id));
  return Response.json({ note, lesson });
}
