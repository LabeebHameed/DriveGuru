import { apiAuth } from "@/server/auth/api";
import { enrollmentsForStudent } from "../../_lib/enrollments";

export const dynamic = "force-dynamic";

/** The learner's enrollments (active first), with course, instructor, vehicle and whether they still need to sign. */
export async function GET() {
  const auth = await apiAuth(["student"]);
  if (auth instanceof Response) return auth;
  const all = await enrollmentsForStudent(auth.sub);
  return Response.json({ enrollment: all.find((e) => e.status === "active") ?? null, enrollments: all });
}
