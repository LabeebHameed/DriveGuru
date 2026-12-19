import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import { notifications } from "@/db/schema";
import { apiAuth } from "@/server/auth/api";

export const dynamic = "force-dynamic";

export async function POST() {
  const auth = await apiAuth(["student", "instructor", "admin"]);
  if (auth instanceof Response) return auth;
  const db = await getDb();
  const rows = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, auth.sub), isNull(notifications.readAt)))
    .returning({ id: notifications.id });
  return Response.json({ marked: rows.length });
}
