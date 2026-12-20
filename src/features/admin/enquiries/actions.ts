"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { leads, lessons, users, vehicles } from "@/db/schema";
import { requireRole } from "@/server/auth/session";
import { hasPickupPoint, placeCarLesson, placeScooterLesson } from "@/server/routing/place-lesson";
import { findConflicts, conflictMessage } from "@/server/scheduling/conflicts";
import { instructorAllowed } from "@/server/scheduling/instructor-rules";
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

/** Book a trial lesson for an enquiry. Checked with the shared conflict rules; the lead moves to "trial booked". */
export async function bookTrial(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const parsed = trialSchema.safeParse(formToObject(formData));
  if (!parsed.success) return firstError(parsed.error);
  const v = parsed.data;
  const db = await getDb();
  const [lead] = await db.select().from(leads).where(eq(leads.id, v.leadId));
  const [instructor] = await db.select({ role: users.role, active: users.active, gender: users.gender }).from(users).where(eq(users.id, v.instructorId));
  if (!lead || !instructor || instructor.role !== "instructor" || !instructor.active) return { error: "Enquiry or instructor not found." };
  // A lead who asked for a woman instructor only gets one (same rule as the free-slot search).
  if (!instructorAllowed(lead.wantsFemaleInstructor, instructor.gender)) return { error: `${lead.name} asked for a woman instructor. Pick a woman instructor.` };

  const startsAt = slotStart(v.date, v.time);
  if (startsAt.getTime() < Date.now()) return { error: "Pick a time in the future." };
  const [picked] = v.vehicleId ? await db.select().from(vehicles).where(eq(vehicles.id, v.vehicleId)) : [];
  if (v.vehicleId && !picked) return { error: "Vehicle not found." };
  const type = picked?.type ?? lead.vehicleType ?? "car";
  const durationMinutes = lessonMinutesFor(type);

  // Same placement as every booking: a car trial joins a route (or starts one), a scooter trial takes a running scooter.
  let vehicleId = v.vehicleId ?? null;
  let routeId: string | null = null;
  const pickup = lead.pickupLat != null && lead.pickupLng != null ? { lat: lead.pickupLat, lng: lead.pickupLng } : null;
  if (type === "car" && hasPickupPoint({ pickupAddress: lead.pickupAddress, pickupLat: lead.pickupLat })) {
    const placed = await placeCarLesson({ startsAt, durationMinutes, pickup, instructorId: v.instructorId, vehicleId: v.vehicleId });
    if (!placed.ok) return { error: placed.error };
    vehicleId = placed.vehicleId;
    routeId = placed.routeId;
  } else if (type === "two_wheeler") {
    const scooter = await placeScooterLesson({ startsAt, durationMinutes, instructorId: v.instructorId, vehicleId: v.vehicleId });
    if (!scooter.ok) return { error: scooter.error };
    vehicleId = scooter.vehicleId;
  } else {
    if (!vehicleId) return { error: "Pick a vehicle." };
    const conflicts = await findConflicts({ startsAt, durationMinutes, instructorId: v.instructorId, vehicleId });
    if (conflicts.length) return { error: [...new Set(conflicts.map((c) => conflictMessage[c.kind]))].join(" ") };
  }

  const [trial] = await db.insert(lessons).values({
    enrollmentId: null,
    leadId: lead.id,
    instructorId: v.instructorId,
    vehicleId,
    routeId,
    kind: "trial",
    startsAt,
    durationMinutes,
    pickupAddress: lead.pickupAddress,
    pickupLat: lead.pickupLat,
    pickupLng: lead.pickupLng,
  }).onConflictDoNothing().returning({ id: lessons.id });
  if (!trial) return { error: "That slot was just taken. Pick another time." };
  if (lead.status === "new" || lead.status === "contacted") await db.update(leads).set({ status: "trial_booked" }).where(eq(leads.id, lead.id));
  revalidatePath("/admin/students");
  revalidatePath(`/admin/students/enquiries/${lead.id}`);
  revalidatePath("/admin/schedule");
  return { ok: true, message: `Trial booked for ${v.date} at ${v.time} (${durationMinutes} min).` };
}
