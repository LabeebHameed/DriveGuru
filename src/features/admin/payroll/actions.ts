"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { instructorPayouts } from "@/db/schema";
import { formatInr } from "@/lib/format";
import { requireRole } from "@/server/auth/session";
import { isYmd } from "./calc";
import { getPayrollRows } from "./queries";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Back to the instructor's page (pay section) with the period and a message in the query string. */
const back = (instructorId: string, from: string, to: string, kind: "ok" | "error", msg: string): never => {
  const path = UUID.test(instructorId) ? `/admin/instructors/${instructorId}` : "/admin/instructors";
  redirect(`${path}?from=${from}&to=${to}&${kind}=${encodeURIComponent(msg)}#pay`);
};

/** Freezes one instructor's pay for a period. Minutes and rate are recomputed here, never trusted from the form. */
export async function createPayoutAction(formData: FormData) {
  await requireRole("admin");
  const instructorId = String(formData.get("instructorId") ?? "");
  const from = formData.get("from");
  const to = formData.get("to");
  if (!isYmd(from) || !isYmd(to) || from > to) redirect(UUID.test(instructorId) ? `/admin/instructors/${instructorId}#pay` : "/admin/instructors");

  const row = (await getPayrollRows(from, to)).find((r) => r.id === instructorId);
  if (!row) return back(instructorId, from, to, "error", "Instructor not found.");
  if (row.hasPayout) return back(instructorId, from, to, "error", `A payout for ${row.name} already exists for this period.`);
  if (row.minutes === 0) return back(instructorId, from, to, "error", `${row.name} taught nothing in this period.`);

  const db = await getDb();
  await db.insert(instructorPayouts).values({
    instructorId,
    periodStart: from,
    periodEnd: to,
    minutesTaught: row.minutes,
    hourlyRateInr: row.rate,
    amountInr: row.amountInr,
  });
  revalidatePath("/admin/instructors");
  revalidatePath(`/admin/instructors/${instructorId}`);
  return back(instructorId, from, to, "ok", `Payout of ${formatInr(row.amountInr)} created for ${row.name}.`);
}

export async function markPaidAction(formData: FormData) {
  await requireRole("admin");
  const id = String(formData.get("id") ?? "");
  const db = await getDb();
  await db.update(instructorPayouts).set({ paidAt: new Date() }).where(and(eq(instructorPayouts.id, id), isNull(instructorPayouts.paidAt)));
  revalidatePath("/admin/instructors", "layout");
  const returnTo = String(formData.get("returnTo") ?? "");
  redirect(returnTo.startsWith("/admin/instructors") ? returnTo : "/admin/instructors");
}
