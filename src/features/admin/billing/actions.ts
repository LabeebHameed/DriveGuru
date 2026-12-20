"use server";

import { and, asc, eq, ne, sum } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { courses, enrollments, invoices, payments } from "@/db/schema";
import type { FormState } from "@/features/admin/students/form-state";
import { enrolmentInvoiceLines } from "@/features/admin/students/logic";
import { createInvoice, recordPayment } from "@/server/billing/invoices";
import { notify } from "@/server/notify";
import { requireRole } from "@/server/auth/session";
import { formatInr } from "@/lib/format";
import { allocatePayment } from "./calc";
import { CATEGORIES, METHODS } from "./labels";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Back to the learner's page (billing section) with a message; the learner id comes from a hidden form field. */
const back = (kind: "ok" | "error", msg: string, studentId?: unknown): never => {
  const to = typeof studentId === "string" && UUID.test(studentId) ? `/admin/students/${studentId}` : "/admin/students";
  redirect(`${to}?${kind}=${encodeURIComponent(msg)}#billing`);
};

const paymentSchema = z.object({
  invoiceId: z.string().min(1),
  amountInr: z.coerce.number().int().positive(),
  method: z.enum(METHODS),
  reference: z.string().trim().max(120).optional(),
});

export async function recordPaymentAction(formData: FormData) {
  await requireRole("admin");
  const parsed = paymentSchema.safeParse(Object.fromEntries(formData));
  const studentHint = formData.get("studentId");
  if (!parsed.success) return back("error", "Enter a valid amount and method.", studentHint);
  const { invoiceId, amountInr, method, reference } = parsed.data;

  const db = await getDb();
  const [inv] = await db.select().from(invoices).where(eq(invoices.id, invoiceId));
  if (!inv) return back("error", "Invoice not found.", studentHint);
  const [{ paid }] = (await db.select({ paid: sum(payments.amountInr) }).from(payments).where(eq(payments.invoiceId, invoiceId))) as [{ paid: string | null }];
  const balance = inv.totalInr - Number(paid ?? 0);
  if (inv.status === "void") return back("error", "That invoice is void.", inv.studentId);
  if (amountInr > balance) return back("error", `Amount is more than the balance (${formatInr(balance)}).`, inv.studentId);

  await recordPayment({ invoiceId, amountInr, method, reference: reference || null });
  revalidatePath(`/admin/students/${inv.studentId}`);
  revalidatePath(`/admin/students/${inv.studentId}/invoices/${invoiceId}`);
  revalidatePath("/admin/students");
  revalidatePath("/admin");
  return back("ok", `Recorded ${formatInr(amountInr)} against ${inv.number}.`, inv.studentId);
}

const lineSchema = z.object({
  category: z.enum(CATEGORIES),
  description: z.string().trim().min(1).max(200),
  quantity: z.coerce.number().int().positive(),
  unitPriceInr: z.coerce.number().int().positive(),
});
const invoiceSchema = z.object({
  studentId: z.string().min(1),
  dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  lines: z.array(lineSchema).min(1),
});

export async function createInvoiceAction(formData: FormData) {
  await requireRole("admin");
  let lines: unknown = [];
  try {
    lines = JSON.parse(String(formData.get("lines") ?? "[]"));
  } catch {
    return back("error", "Could not read the invoice lines.", formData.get("studentId"));
  }
  const parsed = invoiceSchema.safeParse({ studentId: formData.get("studentId"), dueOn: formData.get("dueOn") ?? "", lines });
  if (!parsed.success) return back("error", "Fill in every invoice line (description, quantity, price).", formData.get("studentId"));
  const inv = await createInvoice({ studentId: parsed.data.studentId, lines: parsed.data.lines, dueOn: parsed.data.dueOn || null });
  revalidatePath(`/admin/students/${parsed.data.studentId}`);
  revalidatePath("/admin/students");
  revalidatePath("/admin");
  return redirect(`/admin/students/${parsed.data.studentId}/invoices/${inv.id}?ok=${encodeURIComponent(`Invoice ${inv.number} created.`)}`);
}

export async function sendReminderAction(formData: FormData) {
  await requireRole("admin");
  const invoiceId = String(formData.get("invoiceId") ?? "");
  const db = await getDb();
  const [inv] = await db.select().from(invoices).where(eq(invoices.id, invoiceId));
  if (!inv) return back("error", "Invoice not found.", formData.get("studentId"));
  const [{ paid }] = (await db.select({ paid: sum(payments.amountInr) }).from(payments).where(eq(payments.invoiceId, invoiceId))) as [{ paid: string | null }];
  const balance = inv.totalInr - Number(paid ?? 0);
  if (balance <= 0) return back("error", "Nothing is owed on that invoice.", inv.studentId);
  await notify(inv.studentId, {
    kind: "payment_due",
    title: "Payment reminder",
    href: "/student/billing",
    body: `${formatInr(balance)} is still due on invoice ${inv.number}${inv.dueOn ? ` (due ${inv.dueOn})` : ""}. Please pay at the school desk or by UPI.`,
  });
  revalidatePath(`/admin/students/${inv.studentId}`);
  return back("ok", `Reminder sent for ${inv.number}.`, inv.studentId);
}

const learnerPaymentSchema = z.object({
  studentId: z.string().regex(UUID),
  amountInr: z.coerce.number().int().positive("Enter an amount"),
  method: z.enum(METHODS),
  reference: z.string().trim().max(120).optional(),
});

/**
 * "New payment" popup on a learner's page: the money goes against the oldest invoice with a balance and spills onto the next.
 * With nothing open it raises an invoice from the active enrolment first, so a payment never floats without an invoice.
 */
export async function recordLearnerPayment(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const parsed = learnerPaymentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Enter a valid amount and method." };
  const { studentId, amountInr, method, reference } = parsed.data;

  const db = await getDb();
  const [invs, pays] = await Promise.all([
    db.select().from(invoices).where(and(eq(invoices.studentId, studentId), ne(invoices.status, "void"))).orderBy(asc(invoices.issuedAt)),
    db.select({ invoiceId: payments.invoiceId, amountInr: payments.amountInr }).from(payments).where(eq(payments.studentId, studentId)),
  ]);
  const open = invs
    .map((i) => ({ invoice: i, balance: i.totalInr - pays.filter((p) => p.invoiceId === i.id).reduce((a, p) => a + p.amountInr, 0) }))
    .filter((i) => i.balance > 0);

  if (open.length === 0) {
    const [row] = await db
      .select({ enrollment: enrollments, course: courses })
      .from(enrollments)
      .innerJoin(courses, eq(enrollments.courseId, courses.id))
      .where(and(eq(enrollments.studentId, studentId), eq(enrollments.status, "active")))
      .orderBy(asc(enrollments.createdAt))
      .limit(1);
    if (!row) return { error: "Nothing is owed and there is no active enrolment to invoice." };
    const lines = enrolmentInvoiceLines(row.course);
    const invoice = await createInvoice({ studentId, enrollmentId: row.enrollment.id, lines });
    open.push({ invoice, balance: invoice.totalInr });
  }

  const owed = open.reduce((a, i) => a + i.balance, 0);
  if (amountInr > owed) return { error: `Amount is more than what is owed (${formatInr(owed)}).` };

  const used: string[] = [];
  for (const { item, amountInr: part } of allocatePayment(open, amountInr)) {
    await recordPayment({ invoiceId: item.invoice.id, amountInr: part, method, reference: reference || null });
    used.push(item.invoice.number);
  }
  revalidatePath(`/admin/students/${studentId}`);
  revalidatePath("/admin/students");
  revalidatePath("/admin");
  return { ok: true, message: `Recorded ${formatInr(amountInr)} against ${used.join(", ")}.` };
}
