"use server";

import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { reportShares } from "@/db/schema";
import { requireRole } from "@/server/auth/session";
import { getMetrics } from "./metrics";
import { parseRange } from "./range";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Creates a 7-day read-only link for the chosen range and returns to the dashboard reports section showing it. */
export async function createShareAction(formData: FormData) {
  const session = await requireRole("admin");
  const range = parseRange(formData.get("range"));
  const token = crypto.randomUUID();
  const db = await getDb();
  const createdAt = new Date();
  const metrics = await getMetrics(range, createdAt);
  const snapshot = { ...metrics, start: undefined, end: undefined };
  await db.insert(reportShares).values({ token, range, snapshot, createdById: session.sub, createdAt, expiresAt: new Date(createdAt.getTime() + WEEK_MS) });
  redirect(`/admin/reports?range=${range}&share=${token}#reports`);
}
