"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { instructorLeave, studentDocuments, users } from "@/db/schema";
import { hashPassword } from "@/server/auth/password";
import { requireRole } from "@/server/auth/session";
import { firstError, formToObject, uuid } from "../students/form-data";
import type { FormState } from "../students/form-state";
import { leaveConflicts } from "./queries";
import { instructorSchema, leaveSchema } from "./schema";

const DEFAULT_PASSWORD = "driveguru";
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

async function savePhoto(userId: string, file: File) {
  const db = await getDb();
  const data = Buffer.from(await file.arrayBuffer()).toString("base64");
  await db.insert(studentDocuments).values({ studentId: userId, type: "photo", fileName: file.name, fileUrl: `data:${file.type};base64,${data}`, verified: true });
}

/** Change an instructor's photo straight from their profile card. */
export async function uploadInstructorPhoto(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const id = uuid.safeParse(formData.get("instructorId"));
  const file = formData.get("file");
  if (!id.success || !(file instanceof File) || file.size === 0) return { error: "Choose a photo." };
  if (file.size > MAX_PHOTO_BYTES || !file.type.startsWith("image/")) return { error: "The photo must be an image up to 2 MB." };
  await savePhoto(id.data, file);
  revalidatePath(`/admin/instructors/${id.data}`);
  return { ok: true };
}

/** Create (no id) or update (id) an instructor. New instructors get the default password. */
export async function saveInstructor(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const parsed = instructorSchema.safeParse(formToObject(formData));
  if (!parsed.success) return firstError(parsed.error);
  const { id, email, hourlyRateInr, phone, gender, ...rest } = parsed.data;
  const db = await getDb();
  const lower = email.toLowerCase();
  const [clash] = await db.select({ id: users.id }).from(users).where(id ? and(eq(users.email, lower), ne(users.id, id)) : eq(users.email, lower));
  if (clash) return { error: "Another user already has this email." };
  const values = {
    name: rest.name,
    email: lower,
    phone: phone ?? null,
    gender: gender ?? null,
    shift: rest.shift,
    hourlyRateInr: hourlyRateInr ?? null,
    dateOfBirth: rest.dateOfBirth ?? null,
    address: rest.address ?? null,
    guardianName: rest.guardianName ?? null,
    guardianPhone: rest.guardianPhone ?? null,
    active: rest.active,
  };
  const photo = formData.get("photo");
  const hasPhoto = photo instanceof File && photo.size > 0;
  if (hasPhoto && (photo.size > MAX_PHOTO_BYTES || !photo.type.startsWith("image/"))) return { error: "The photo must be an image up to 2 MB." };

  revalidatePath("/admin/instructors");
  if (id) {
    await db.update(users).set(values).where(and(eq(users.id, id), eq(users.role, "instructor")));
    revalidatePath(`/admin/instructors/${id}`);
    return { ok: true, message: "Instructor saved." };
  }
  const [created] = await db.insert(users).values({ ...values, role: "instructor", passwordHash: await hashPassword(DEFAULT_PASSWORD) }).returning({ id: users.id });
  if (hasPhoto) await savePhoto(created!.id, photo);
  return { ok: true, instructorId: created!.id, password: DEFAULT_PASSWORD, message: `${rest.name} added. They sign in with their email and the default password "${DEFAULT_PASSWORD}".` };
}

/** Mark leave or sick days. Reports how many scheduled lessons now need reassigning. */
export async function addLeave(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const parsed = leaveSchema.safeParse(formToObject(formData));
  if (!parsed.success) return firstError(parsed.error);
  const v = parsed.data;
  const db = await getDb();
  await db.insert(instructorLeave).values({ instructorId: v.instructorId, fromDate: v.fromDate, toDate: v.toDate, reason: v.reason ?? null });
  const { affectedLessons: affected, conflictHref } = await leaveConflicts(v.instructorId, v.fromDate, v.toDate);
  revalidatePath("/admin/instructors");
  revalidatePath(`/admin/instructors/${v.instructorId}`);
  revalidatePath("/admin/schedule");
  return conflictHref
    ? { ok: true, message: `Leave saved. ${affected} scheduled lesson${affected === 1 ? "" : "s"} in this range need a new instructor.`, href: conflictHref, hrefLabel: "Reassign in schedule" }
    : { ok: true, message: "Leave saved. No scheduled lessons are affected." };
}

export async function deleteLeave(formData: FormData): Promise<void> {
  await requireRole("admin");
  const id = uuid.safeParse(formData.get("leaveId"));
  if (!id.success) return;
  const db = await getDb();
  await db.delete(instructorLeave).where(eq(instructorLeave.id, id.data));
  revalidatePath("/admin/instructors");
  revalidatePath("/admin/schedule");
}
