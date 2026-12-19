"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { leads, lessons, vehicles } from "@/db/schema";
import { requireRole } from "@/server/auth/session";
import { findConflicts, conflictMessage } from "@/server/scheduling/conflicts";
import { lessonMinutesFor } from "@/server/scheduling/rules";
import { firstError, formToObject } from "../students/form-data";
import type { FormState } from "../students/form-state";
import { slotStart } from "./logic";
import { leadSchema, statusSchema, trialSchema } from "./schema";

export async function createLead(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const parsed = leadSchema.safeParse(formToObject(formData));
  if (!parsed.success) return firstError(parsed.error);
  const db = await getDb();
  const [lead] = await db
    .insert(leads)
    .values({ ...parsed.data, email: parsed.data.email?.toLowerCase() })
    .returning({ id: leads.id });
  revalidatePath("/admin/students");
  return { ok: true, message: `${parsed.data.name} added.`, href: `/admin/students/enquiries/${lead!.id}`, hrefLabel: "Open enquiry" };
}

export async function setLeadStatus(formData: FormData): Promise<void> {
  await requireRole("admin");
  const parsed = statusSchema.safeParse(formToObject(formData));
  if (!parsed.success) return;
  const db = await getDb();
  await db.update(leads).set({ status: parsed.data.status }).where(eq(leads.id, parsed.data.leadId));
  revalidatePath("/admin/students");
  revalidatePath(`/admin/students/enquiries/${parsed.data.leadId}`);
}

/** Move a board card only if it still has the status the admin saw. */
export async function moveEnquiry(leadId: string, from: string, to: string): Promise<{ ok: true } | { error: string }> {
  await requireRole("admin");
  const previous = statusSchema.safeParse({ leadId, status: from });
  const next = statusSchema.safeParse({ leadId, status: to });
  if (!previous.success || !next.success || next.data.status === "converted") {
    return { error: "Choose a valid status. Use enrolment to convert an enquiry." };
  }
  const db = await getDb();
  const [updated] = await db.update(leads)
    .set({ status: next.data.status })
    .where(and(eq(leads.id, next.data.leadId), eq(leads.status, previous.data.status), isNull(leads.studentId)))
    .returning({ id: leads.id });

  revalidatePath("/admin/students");
  revalidatePath(`/admin/students/enquiries/${next.data.leadId}`);
  if (!updated) return { error: "This enquiry changed elsewhere. Check its current status and try again." };
  revalidatePath("/admin");
  return { ok: true };
}

/** Book a trial lesson for an enquiry. Checked with the shared conflict rules; the lead moves to "trial booked". */
export async function bookTrial(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const parsed = trialSchema.safeParse(formToObject(formData));
  if (!parsed.success) return firstError(parsed.error);
  const v = parsed.data;
  const db = await getDb();
  const [lead] = await db.select().from(leads).where(eq(leads.id, v.leadId));
  const [vehicle] = await db.select().from(vehicles).where(eq(vehicles.id, v.vehicleId));
  if (!lead || !vehicle) return { error: "Enquiry or vehicle not found." };

  const startsAt = slotStart(v.date, v.time);
  if (startsAt.getTime() < Date.now()) return { error: "Pick a time in the future." };
  const durationMinutes = lessonMinutesFor(vehicle.type);
  const conflicts = await findConflicts({ startsAt, durationMinutes, instructorId: v.instructorId, vehicleId: v.vehicleId });
  if (conflicts.length) return { error: [...new Set(conflicts.map((c) => conflictMessage[c.kind]))].join(" ") };

  await db.insert(lessons).values({
    enrollmentId: null,
    leadId: lead.id,
    instructorId: v.instructorId,
    vehicleId: v.vehicleId,
    kind: "trial",
    startsAt,
    durationMinutes,
    pickupAddress: lead.pickupAddress,
  });
  if (lead.status === "new" || lead.status === "contacted") await db.update(leads).set({ status: "trial_booked" }).where(eq(leads.id, lead.id));
  revalidatePath("/admin/students");
  revalidatePath(`/admin/students/enquiries/${lead.id}`);
  revalidatePath("/admin/schedule");
  return { ok: true, message: `Trial booked for ${v.date} at ${v.time} (${durationMinutes} min).` };
}
