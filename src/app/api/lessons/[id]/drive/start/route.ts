import { eq } from "drizzle-orm";
import { lessons } from "@/db/schema";
import { apiAuth, jsonError } from "@/server/auth/api";
import { startDrive } from "@/server/routing/fleet";
import { uuid } from "../../../../_lib/http";
import { queryLessons } from "../../../../_lib/lessons";

export const dynamic = "force-dynamic";

/** Instructor: the learner takes the wheel (boarded -> driving). One learner drives per route at a time. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiAuth(["instructor"]);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!uuid.safeParse(id).success) return jsonError("Lesson not found.", 404);

  const result = await startDrive({ instructorId: auth.sub, lessonId: id });
  if (!result.ok) return jsonError(result.error, result.status);
  const [lesson] = await queryLessons(eq(lessons.id, id));
  return Response.json({ lesson });
}
