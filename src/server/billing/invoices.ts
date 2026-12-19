import "server-only";
import { count, eq, sum } from "drizzle-orm";
import { getDb } from "@/db/client";
import { invoiceItems, invoices, payments } from "@/db/schema";
import { computeInvoice, invoiceStatus, type Line } from "./gst";

/** Create an invoice with GST and line items. Returns the invoice row. */
export async function createInvoice(input: { studentId: string; enrollmentId?: string | null; lines: Line[]; dueOn?: string | null }) {
  const db = await getDb();
  const calc = computeInvoice(input.lines);
  const [{ n }] = (await db.select({ n: count() }).from(invoices)) as [{ n: number }];
  const number = `FG-${new Date().getFullYear()}-${String(n + 1).padStart(4, "0")}`;
  const [inv] = await db
    .insert(invoices)
    .values({
      number,
      studentId: input.studentId,
      enrollmentId: input.enrollmentId ?? null,
      subtotalInr: calc.subtotalInr,
      gstRatePct: calc.gstRatePct,
      gstInr: calc.gstInr,
      govtFeeInr: calc.govtFeeInr,
      totalInr: calc.totalInr,
      dueOn: input.dueOn ?? null,
    })
    .returning();
  await db.insert(invoiceItems).values(calc.items.map((i) => ({ ...i, invoiceId: inv!.id })));
  return inv!;
}

/** Record a payment and update the invoice status. */
export async function recordPayment(input: { invoiceId: string; amountInr: number; method: "cash" | "card" | "upi"; reference?: string | null }) {
  const db = await getDb();
  const [inv] = await db.select().from(invoices).where(eq(invoices.id, input.invoiceId));
  if (!inv) throw new Error("Invoice not found");
  await db.insert(payments).values({ invoiceId: inv.id, studentId: inv.studentId, amountInr: input.amountInr, method: input.method, reference: input.reference ?? null });
  const [{ paid }] = (await db.select({ paid: sum(payments.amountInr) }).from(payments).where(eq(payments.invoiceId, inv.id))) as [{ paid: string | null }];
  const status = invoiceStatus(inv.totalInr, Number(paid ?? 0));
  await db.update(invoices).set({ status }).where(eq(invoices.id, inv.id));
  return { status, paidInr: Number(paid ?? 0) };
}
