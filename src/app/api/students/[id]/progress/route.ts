import { apiAuth, jsonError } from "@/server/auth/api";
import { uuid } from "../../../_lib/http";
import { getStudentProgress } from "../../../_lib/progress";

export const dynamic = "force-dynamic";

/** A learner's progress. The learner, any instructor and admin may read it; learners can share it with a parent. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiAuth(["student", "instructor", "admin"]);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!uuid.safeParse(id).success) return jsonError("Student not found.", 404);
  if (auth.role === "student" && auth.sub !== id) return jsonError("Student not found.", 404);
  const progress = await getStudentProgress(id);
  if (!progress) return jsonError("Student not found.", 404);
  return Response.json(progress);
}
