import { eq } from "drizzle-orm";
import { z } from "zod";
import { lessons } from "@/db/schema";
import { apiAuth, jsonError } from "@/server/auth/api";
import { boardLesson } from "@/server/routing/fleet";
import { readJson, uuid } from "../../_lib/http";
import { queryLessons } from "../../_lib/lessons";

export const dynamic = "force-dynamic";

const body = z.object({ vehicleId: uuid, sig: z.string().min(1).max(64) });

/** Learner scans the car QR to board: links them to the car and the instructor who has it out. */
export async function POST(req: Request) {
  const auth = await apiAuth(["student"]);
  if (auth instanceof Response) return auth;
  const input = await readJson(req, body);
  if (input instanceof Response) return input;

  const result = await boardLesson({ studentId: auth.sub, ...input });
  if (!result.ok) return jsonError(result.error, result.status);
  const [lesson] = await queryLessons(eq(lessons.id, result.lessonId));
  return Response.json({ lesson });
}
