import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import { enrollments } from "@/db/schema";
import { apiAuth, jsonError } from "@/server/auth/api";
import { isGuardian } from "@/server/auth/session";
import { readJson, uuid } from "../../../_lib/http";

export const dynamic = "force-dynamic";

const body = z.object({ signedName: z.string().trim().min(2).max(120) });

/** E-sign the enrolment agreement by typing the full name. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiAuth(["student"]);
  if (auth instanceof Response) return auth;
  if (isGuardian(auth)) return jsonError("The learner signs their own enrollment form.", 403);
  const { id } = await params;
  if (!uuid.safeParse(id).success) return jsonError("Enrollment not found.", 404);
  const input = await readJson(req, body);
  if (input instanceof Response) return input;

  const db = await getDb();
  const [row] = await db
    .update(enrollments)
    .set({ signedName: input.signedName, signedAt: new Date() })
    .where(and(eq(enrollments.id, id), eq(enrollments.studentId, auth.sub)))
    .returning({ id: enrollments.id, signedName: enrollments.signedName, signedAt: enrollments.signedAt });
  if (!row) return jsonError("Enrollment not found.", 404);
  return Response.json({ enrollment: row });
}
