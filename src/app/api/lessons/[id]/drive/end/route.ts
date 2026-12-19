import { eq } from "drizzle-orm";
import { lessons } from "@/db/schema";
import { apiAuth, jsonError } from "@/server/auth/api";
import { endDrive } from "@/server/routing/fleet";
import { uuid } from "../../../../_lib/http";
import { queryLessons } from "../../../../_lib/lessons";

export const dynamic = "force-dynamic";

/** Instructor: the learner's turn ends (driving -> driven); the lesson is completed here and the actual drive minutes are returned. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiAuth(["instructor"]);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!uuid.safeParse(id).success) return jsonError("Lesson not found.", 404);

  const result = await endDrive({ instructorId: auth.sub, lessonId: id });
  if (!result.ok) return jsonError(result.error, result.status);
  const [lesson] = await queryLessons(eq(lessons.id, id));
  return Response.json({ lesson, driveMinutes: result.driveMinutes ?? null });
}
