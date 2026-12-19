import "server-only";
import { getDb } from "@/db/client";
import { notifications } from "@/db/schema";

type Kind = typeof notifications.$inferInsert.kind;

/** Drop a message in one or more users' in-app inbox. SMS/WhatsApp can hang off this later. */
export async function notify(userIds: string | string[], msg: { kind: Kind; title: string; body: string; href?: string }) {
  const ids = [...new Set(Array.isArray(userIds) ? userIds : [userIds])].filter(Boolean);
  if (!ids.length) return;
  const db = await getDb();
  await db.insert(notifications).values(ids.map((userId) => ({ userId, ...msg })));
}
