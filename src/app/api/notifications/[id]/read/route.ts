import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { notifications } from "@/db/schema";
import { apiAuth, jsonError } from "@/server/auth/api";
import { uuid } from "../../../_lib/http";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiAuth(["student", "instructor", "admin"]);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!uuid.safeParse(id).success) return jsonError("Notification not found.", 404);
  const db = await getDb();
  const [row] = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.id, id), eq(notifications.userId, auth.sub)))
    .returning({ id: notifications.id, readAt: notifications.readAt });
  if (!row) return jsonError("Notification not found.", 404);
  return Response.json({ notification: row });
}
