import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import { courses, enrollments } from "@/db/schema";
import { apiAuth, jsonError } from "@/server/auth/api";
import { freeSlots } from "@/server/scheduling/availability";
import { parseYmd } from "@/server/scheduling/slot-grid";
import { resolveEnrollment } from "../_lib/enrollments";
import { readQuery, uuid } from "../_lib/http";

export const dynamic = "force-dynamic";

const query = z.object({
  date: z.string().refine((s) => parseYmd(s) !== null, "date must be YYYY-MM-DD"),
  enrollmentId: uuid.optional(),
  /** Admin without an enrollment. */
  vehicleType: z.enum(["car", "two_wheeler"]).optional(),
  wantsFemaleInstructor: z.enum(["true", "false"]).optional(),
});

/** Free start times for a day. Students get slots for their own enrollment. */
export async function GET(req: Request) {
  const auth = await apiAuth(["student", "admin"]);
  if (auth instanceof Response) return auth;
  const q = readQuery(req, query);
  if (q instanceof Response) return q;

  let enrollmentId = q.enrollmentId;
  if (auth.role === "student") {
    const e = await resolveEnrollment(auth.sub, q.enrollmentId);
    if (!e) return jsonError("No active enrollment.", 404);
    enrollmentId = e.id;
  }

  let vehicleType = q.vehicleType;
  if (enrollmentId) {
    const db = await getDb();
    const [e] = await db.select({ type: courses.vehicleType }).from(enrollments).innerJoin(courses, eq(courses.id, enrollments.courseId)).where(eq(enrollments.id, enrollmentId));
    if (!e) return jsonError("Enrollment not found.", 404);
    vehicleType = e.type;
  }
  if (!vehicleType) return jsonError("Pass enrollmentId or vehicleType.");

  const slots = await freeSlots({
    date: q.date,
    vehicleType,
    enrollmentId,
    wantsFemaleInstructor: q.wantsFemaleInstructor ? q.wantsFemaleInstructor === "true" : undefined,
  });
  return Response.json({ date: q.date, slots });
}
