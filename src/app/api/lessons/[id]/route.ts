import { eq } from "drizzle-orm";
import { z } from "zod";
import { lessons } from "@/db/schema";
import { apiAuth, jsonError } from "@/server/auth/api";
import { cancelLesson, completeLesson, markNoShow, moveLesson, type LessonResult } from "@/server/scheduling/booking";
import { dateInput, lessonFailure, readJson, uuid } from "../../_lib/http";
import { lessonOwner, queryLessons } from "../../_lib/lessons";

export const dynamic = "force-dynamic";

const body = z.object({
  action: z.enum(["move", "cancel", "complete", "no_show"]),
  startsAt: dateInput.optional(),
  /** Optional on move (the availability endpoint returns them with each slot). */
  instructorId: uuid.optional(),
  vehicleId: uuid.optional(),
});

/** Who may do what: students move/cancel their own, instructors complete/no-show their own, admin everything. */
const ALLOWED = {
  student: ["move", "cancel"],
  instructor: ["complete", "no_show"],
  admin: ["move", "cancel", "complete", "no_show"],
} as const;

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiAuth(["student", "instructor", "admin"]);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!uuid.safeParse(id).success) return jsonError("Lesson not found.", 404);
  const input = await readJson(req, body);
  if (input instanceof Response) return input;

  const owner = await lessonOwner(id);
  // Same answer for "missing" and "not yours" so ids can't be probed.
  if (!owner) return jsonError("Lesson not found.", 404);
  if (auth.role === "student" && owner.studentId !== auth.sub) return jsonError("Lesson not found.", 404);
  if (auth.role === "instructor" && owner.instructorId !== auth.sub) return jsonError("Lesson not found.", 404);
  if (!(ALLOWED[auth.role] as readonly string[]).includes(input.action)) return jsonError("You cannot do that to this lesson.", 403);

  let result: LessonResult;
  switch (input.action) {
    case "move":
      if (!input.startsAt) return jsonError("startsAt is required to move a lesson.");
      if (auth.role === "student" && input.startsAt.getTime() < Date.now()) return jsonError("Pick a time in the future.");
      result = await moveLesson(id, input.startsAt, input.instructorId, input.vehicleId);
      break;
    case "cancel":
      result = await cancelLesson(id, auth.role === "student" ? "student" : auth.role === "instructor" ? "instructor" : "admin");
      break;
    case "complete":
      result = await completeLesson(id);
      break;
    case "no_show":
      result = await markNoShow(id);
      break;
  }
  if (!result.ok) return lessonFailure(result);
  const [lesson] = await queryLessons(eq(lessons.id, id));
  return Response.json({ lesson });
}
