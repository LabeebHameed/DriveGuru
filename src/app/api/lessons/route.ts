import { and, eq, gte, lt } from "drizzle-orm";
import { z } from "zod";
import { enrollments, lessons } from "@/db/schema";
import { apiAuth, jsonError } from "@/server/auth/api";
import { bookLesson } from "@/server/scheduling/booking";
import { dateInput, lessonFailure, readJson, readQuery, uuid } from "../_lib/http";
import { queryLessons } from "../_lib/lessons";
import { resolveEnrollment } from "../_lib/enrollments";

export const dynamic = "force-dynamic";

const listQuery = z.object({ from: dateInput.optional(), to: dateInput.optional() });

/** Lessons in a range (default: today for 30 days). Students see their own, instructors theirs, admin all. */
export async function GET(req: Request) {
  const auth = await apiAuth(["student", "instructor", "admin"]);
  if (auth instanceof Response) return auth;
  const q = readQuery(req, listQuery);
  if (q instanceof Response) return q;

  const from = q.from ?? new Date(new Date().setHours(0, 0, 0, 0));
  const to = q.to ?? new Date(from.getTime() + 30 * 86_400_000);
  const scope = auth.role === "student" ? eq(enrollments.studentId, auth.sub) : auth.role === "instructor" ? eq(lessons.instructorId, auth.sub) : undefined;
  const items = await queryLessons(and(gte(lessons.startsAt, from), lt(lessons.startsAt, to), scope));
  return Response.json({ lessons: items });
}

const bookBody = z.object({
  enrollmentId: uuid.optional(),
  startsAt: dateInput,
  instructorId: uuid.optional(),
  vehicleId: uuid.optional(),
});

/** Book a lesson. Students book on their own enrollment; admin names one. */
export async function POST(req: Request) {
  const auth = await apiAuth(["student", "admin"]);
  if (auth instanceof Response) return auth;
  const body = await readJson(req, bookBody);
  if (body instanceof Response) return body;

  let enrollmentId = body.enrollmentId;
  if (auth.role === "student") {
    const e = await resolveEnrollment(auth.sub, body.enrollmentId);
    if (!e) return jsonError("No active enrollment.", 404);
    enrollmentId = e.id;
    if (body.startsAt.getTime() < Date.now()) return jsonError("Pick a time in the future.");
  }
  if (!enrollmentId) return jsonError("enrollmentId is required.");

  const result = await bookLesson({ enrollmentId, startsAt: body.startsAt, instructorId: body.instructorId, vehicleId: body.vehicleId });
  if (!result.ok) return lessonFailure(result);
  const [lesson] = await queryLessons(eq(lessons.id, result.lesson.id));
  return Response.json({ lesson, invoiceId: result.invoiceId ?? null }, { status: 201 });
}
