import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { apiAuth, jsonError } from "@/server/auth/api";

export const dynamic = "force-dynamic";

/** The signed-in user's profile and role. */
export async function GET() {
  const auth = await apiAuth(["student", "instructor", "admin"]);
  if (auth instanceof Response) return auth;
  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.id, auth.sub));
  if (!u) return jsonError("User not found.", 404);
  return Response.json({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    phone: u.phone,
    gender: u.gender,
    address: u.address,
    dateOfBirth: u.dateOfBirth,
    shift: u.shift,
    guardian: u.role === "student" ? { name: u.guardianName, phone: u.guardianPhone, email: u.guardianEmail } : undefined,
  });
}
