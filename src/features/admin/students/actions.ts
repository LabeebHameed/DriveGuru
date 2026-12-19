"use server";

import { and, eq, isNull, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { courses, enrollments, leads, licenceCases, practiceTestBookings, studentDocuments, users } from "@/db/schema";
import { hashPassword } from "@/server/auth/password";
import { requireRole } from "@/server/auth/session";
import { createInvoice, recordPayment } from "@/server/billing/invoices";
import { computeInvoice } from "@/server/billing/gst";
import { notify } from "@/server/notify";
import { firstError, formToObject, uuid } from "./form-data";
import type { FormState } from "./form-state";
import { enrolmentInvoiceLines, initialLicenceCase, isPerLesson } from "./logic";
import { documentType, enrollmentStatus, enrolSchema, learnerSchema, profileSchema } from "./schema";

const DEFAULT_PASSWORD = "driveguru";
const MAX_FILE_BYTES = 2 * 1024 * 1024;

/** Create a learner: user, enrolment, licence case, invoice and optional first payment. Converts the lead when given. */
export async function createLearner(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const parsed = learnerSchema.safeParse(formToObject(formData));
  if (!parsed.success) return firstError(parsed.error);
  const v = parsed.data;
  const db = await getDb();

  const photo = formData.get("photo");
  const hasPhoto = photo instanceof File && photo.size > 0;
  if (hasPhoto) {
    if (photo.size > MAX_FILE_BYTES) return { error: "The photo is larger than 2 MB." };
    if (!photo.type.startsWith("image/")) return { error: "The photo must be an image." };
  }

  const docFiles = (["id_proof", "address_proof"] as const)
    .map((type) => ({ type, file: formData.get(`doc_${type}`) }))
    .filter((d): d is { type: "id_proof" | "address_proof"; file: File } => d.file instanceof File && d.file.size > 0);
  for (const d of docFiles) {
    if (d.file.size > MAX_FILE_BYTES) return { error: `The ${d.type === "id_proof" ? "ID proof" : "address proof"} is larger than 2 MB.` };
    if (!/^(image\/|application\/pdf)/.test(d.file.type)) return { error: "Documents must be an image or a PDF." };
  }

  const [course] = await db.select().from(courses).where(eq(courses.id, v.courseId));
  if (!course) return { error: "Choose a course." };
  if (isPerLesson(course) && !v.lessons) return { error: "Enter how many lessons this refresher covers." };
  const [clash] = await db.select({ id: users.id }).from(users).where(eq(users.email, v.email));
  if (clash) return { error: "A user with this email already exists." };

  const lines = enrolmentInvoiceLines(course, v.lessons ?? 1);
  const total = computeInvoice(lines).totalInr;
  const initial = v.initialAmount ?? 0;
  if (initial > total) return { error: `The first payment cannot be more than the invoice total.` };

  const [student] = await db
    .insert(users)
    .values({
      name: v.name,
      email: v.email,
      phone: v.phone,
      role: "student",
      passwordHash: await hashPassword(DEFAULT_PASSWORD),
      gender: v.gender ?? null,
      dateOfBirth: v.dateOfBirth ?? null,
      address: v.address ?? v.pickupAddress ?? null,
      homeLat: v.pickupLat ?? null,
      homeLng: v.pickupLng ?? null,
      guardianName: v.guardianName ?? null,
      guardianPhone: v.guardianPhone ?? null,
      guardianEmail: v.guardianEmail ?? null,
    })
    .returning();
  const [enrollment] = await db
    .insert(enrollments)
    .values({
      studentId: student!.id,
      courseId: course.id,
      instructorId: v.instructorId ?? null,
      vehicleId: v.vehicleId ?? null,
      pickupAddress: v.pickupAddress ?? null,
      pickupLat: v.pickupLat ?? null,
      pickupLng: v.pickupLng ?? null,
      outsideAreaOverride: v.outsideAreaOverride,
      preferredTime: v.preferredTime ?? null,
      wantsFemaleInstructor: v.wantsFemaleInstructor,
    })
    .returning();
  await db.insert(licenceCases).values({ studentId: student!.id, ...initialLicenceCase(v) });
  if (hasPhoto) {
    const data = Buffer.from(await photo.arrayBuffer()).toString("base64");
    await db.insert(studentDocuments).values({ studentId: student!.id, type: "photo", fileName: photo.name, fileUrl: `data:${photo.type};base64,${data}` });
  }
  for (const d of docFiles) {
    const data = Buffer.from(await d.file.arrayBuffer()).toString("base64");
    await db.insert(studentDocuments).values({ studentId: student!.id, type: d.type, fileName: d.file.name, fileUrl: `data:${d.file.type};base64,${data}` });
  }
  const invoice = await createInvoice({ studentId: student!.id, enrollmentId: enrollment!.id, lines });
  if (initial > 0) await recordPayment({ invoiceId: invoice.id, amountInr: initial, method: v.method });
  if (v.leadId) await db.update(leads).set({ status: "converted", studentId: student!.id }).where(eq(leads.id, v.leadId));
  await notify(student!.id, { kind: "general", title: "Welcome to DriveGuru", body: `You are enrolled in ${course.name}. Sign in to see your lessons.`, href: "/student" });

  revalidatePath("/admin/students");
  return {
    ok: true,
    studentId: student!.id,
    password: DEFAULT_PASSWORD,
    message: `${student!.name} is enrolled. Invoice ${invoice.number} created${initial > 0 ? ` with a first payment of ₹${initial}` : ""}.`,
  };
}

export async function updateProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const parsed = profileSchema.safeParse(formToObject(formData));
  if (!parsed.success) return firstError(parsed.error);
  const { studentId, email, active, ...rest } = parsed.data;
  const db = await getDb();
  const [clash] = await db.select({ id: users.id }).from(users).where(and(eq(users.email, email.toLowerCase()), ne(users.id, studentId)));
  if (clash) return { error: "Another user already has this email." };
  await db
    .update(users)
    .set({
      name: rest.name,
      phone: rest.phone ?? null,
      email: email.toLowerCase(),
      gender: rest.gender ?? null,
      dateOfBirth: rest.dateOfBirth ?? null,
      address: rest.address ?? null,
      guardianName: rest.guardianName ?? null,
      guardianPhone: rest.guardianPhone ?? null,
      guardianEmail: rest.guardianEmail ?? null,
      active,
    })
    .where(and(eq(users.id, studentId), eq(users.role, "student")));
  revalidatePath(`/admin/students/${studentId}`);
  revalidatePath("/admin/students");
  return { ok: true, message: "Profile saved." };
}

async function applyEnrollmentStatus(formData: FormData): Promise<boolean> {
  const id = uuid.safeParse(formData.get("enrollmentId"));
  const status = enrollmentStatus.safeParse(formData.get("status"));
  if (!id.success || !status.success) return false;
  const db = await getDb();
  const [row] = await db.update(enrollments).set({ status: status.data }).where(eq(enrollments.id, id.data)).returning({ studentId: enrollments.studentId });
  if (row) revalidatePath(`/admin/students/${row.studentId}`);
  revalidatePath("/admin/students");
  return Boolean(row);
}

export async function setEnrollmentStatus(formData: FormData): Promise<void> {
  await requireRole("admin");
  await applyEnrollmentStatus(formData);
}

/** Same as setEnrollmentStatus, for the "Change status" popup (reports back to <ActionForm>). */
export async function changeEnrollmentStatus(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  return (await applyEnrollmentStatus(formData)) ? { ok: true, message: "Status updated." } : { error: "Could not update the status." };
}

/** Enrol an existing learner in another course (with its invoice). */
export async function enrolInCourse(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const parsed = enrolSchema.safeParse(formToObject(formData));
  if (!parsed.success) return firstError(parsed.error);
  const v = parsed.data;
  const db = await getDb();
  const [course] = await db.select().from(courses).where(eq(courses.id, v.courseId));
  if (!course) return { error: "Choose a course." };
  if (isPerLesson(course) && !v.lessons) return { error: "Enter how many lessons this refresher covers." };
  const [home] = await db.select({ lat: users.homeLat, lng: users.homeLng }).from(users).where(eq(users.id, v.studentId));
  const [enrollment] = await db
    .insert(enrollments)
    .values({
      studentId: v.studentId,
      courseId: course.id,
      instructorId: v.instructorId ?? null,
      vehicleId: v.vehicleId ?? null,
      pickupLat: home?.lat ?? null,
      pickupLng: home?.lng ?? null,
    })
    .returning();
  const invoice = await createInvoice({ studentId: v.studentId, enrollmentId: enrollment!.id, lines: enrolmentInvoiceLines(course, v.lessons ?? 1) });
  revalidatePath(`/admin/students/${v.studentId}`);
  revalidatePath("/admin/students");
  return { ok: true, message: `Enrolled in ${course.name}. Invoice ${invoice.number} created.`, href: `/admin/students/${v.studentId}/invoices/${invoice.id}`, hrefLabel: "Open invoice" };
}

export async function uploadDocument(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const studentId = uuid.safeParse(formData.get("studentId"));
  const type = documentType.safeParse(formData.get("type"));
  const file = formData.get("file");
  if (!studentId.success || !type.success) return { error: "Choose a document type." };
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file to upload." };
  if (file.size > MAX_FILE_BYTES) return { error: "The file is larger than 2 MB." };
  if (!/^(image\/|application\/pdf)/.test(file.type)) return { error: "Upload an image or a PDF." };
  const data = Buffer.from(await file.arrayBuffer()).toString("base64");
  const db = await getDb();
  await db.insert(studentDocuments).values({ studentId: studentId.data, type: type.data, fileName: file.name, fileUrl: `data:${file.type};base64,${data}` });
  revalidatePath(`/admin/students/${studentId.data}`);
  revalidatePath("/admin/students");
  return { ok: true, message: "Document uploaded." };
}

export async function toggleDocumentVerified(formData: FormData): Promise<void> {
  await requireRole("admin");
  const id = uuid.safeParse(formData.get("documentId"));
  if (!id.success) return;
  const db = await getDb();
  const [doc] = await db.select().from(studentDocuments).where(eq(studentDocuments.id, id.data));
  if (!doc) return;
  await db.update(studentDocuments).set({ verified: !doc.verified }).where(eq(studentDocuments.id, doc.id));
  revalidatePath(`/admin/students/${doc.studentId}`);
}

/** Schedule a practice test (road signs and rules) for a learner and tell them. */
export async function schedulePracticeTest(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const studentId = String(formData.get("studentId") ?? "");
  const when = new Date(String(formData.get("scheduledFor") ?? ""));
  if (!uuid.safeParse(studentId).success) return { error: "Unknown student." };
  if (Number.isNaN(when.getTime())) return { error: "Pick a date and time." };
  if (when.getTime() < Date.now()) return { error: "Pick a time in the future." };
  const db = await getDb();
  await db.insert(practiceTestBookings).values({ studentId, scheduledFor: when });
  await notify(studentId, {
    kind: "general",
    title: "Practice test scheduled",
    body: `Your road signs and rules practice test is on ${when.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}. Take it on your phone.`,
    href: "/student",
  });
  revalidatePath(`/admin/students/${studentId}`);
  return { ok: true, message: "Practice test scheduled." };
}

/** Cancel a scheduled practice test. */
export async function cancelPracticeTest(formData: FormData): Promise<void> {
  await requireRole("admin");
  const id = String(formData.get("bookingId") ?? "");
  const studentId = String(formData.get("studentId") ?? "");
  if (!uuid.safeParse(id).success) return;
  const db = await getDb();
  await db.delete(practiceTestBookings).where(and(eq(practiceTestBookings.id, id), isNull(practiceTestBookings.completedAt)));
  revalidatePath(`/admin/students/${studentId}`);
}
