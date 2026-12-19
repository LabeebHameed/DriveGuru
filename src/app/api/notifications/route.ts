import { and, count, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import { notifications } from "@/db/schema";
import { apiAuth } from "@/server/auth/api";

export const dynamic = "force-dynamic";

/** The signed-in user's inbox (latest 50) and unread count. */
export async function GET() {
  const auth = await apiAuth(["student", "instructor", "admin"]);
  if (auth instanceof Response) return auth;
  const db = await getDb();
  const [items, [unread]] = await Promise.all([
    db.select().from(notifications).where(eq(notifications.userId, auth.sub)).orderBy(desc(notifications.createdAt)).limit(50),
    db.select({ n: count() }).from(notifications).where(and(eq(notifications.userId, auth.sub), isNull(notifications.readAt))),
  ]);
  return Response.json({ unread: unread?.n ?? 0, notifications: items });
}
