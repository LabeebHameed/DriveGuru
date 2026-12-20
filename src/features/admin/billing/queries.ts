import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { invoiceItems, invoices, payments, users } from "@/db/schema";
import type { InvoiceRow } from "./calc";

/** Every invoice with what's been paid, newest first. */
export async function listInvoices(studentId?: string): Promise<InvoiceRow[]> {
  const db = await getDb();
  const [invs, pays] = await Promise.all([
    db
      .select({
        id: invoices.id,
        number: invoices.number,
        studentId: invoices.studentId,
        studentName: users.name,
        issuedAt: invoices.issuedAt,
        dueOn: invoices.dueOn,
        totalInr: invoices.totalInr,
        status: invoices.status,
      })
      .from(invoices)
      .innerJoin(users, eq(invoices.studentId, users.id))
      .where(studentId ? eq(invoices.studentId, studentId) : undefined)
      .orderBy(desc(invoices.issuedAt)),
    db.select({ invoiceId: payments.invoiceId, amountInr: payments.amountInr, method: payments.method }).from(payments).where(studentId ? eq(payments.studentId, studentId) : undefined),
  ]);
  const paid = new Map<string, { sum: number; methods: Set<string> }>();
  for (const p of pays) {
    const e = paid.get(p.invoiceId) ?? { sum: 0, methods: new Set<string>() };
    e.sum += p.amountInr;
    e.methods.add(p.method);
    paid.set(p.invoiceId, e);
  }
  return invs.map((i) => {
    const e = paid.get(i.id);
    const paidInr = e?.sum ?? 0;
    return { ...i, paidInr, balanceInr: i.totalInr - paidInr, methods: [...(e?.methods ?? [])] };
  });
}

export async function listStudents() {
  const db = await getDb();
  return db.select({ id: users.id, name: users.name }).from(users).where(eq(users.role, "student")).orderBy(asc(users.name));
}

export async function getInvoiceDetail(id: string, studentId: string) {
  const db = await getDb();
  const [inv] = await db.select().from(invoices).where(and(eq(invoices.id, id), eq(invoices.studentId, studentId)));
  if (!inv) return null;
  const [[student], items, pays] = await Promise.all([
    db.select().from(users).where(eq(users.id, inv.studentId)),
    db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, id)),
    db.select().from(payments).where(eq(payments.invoiceId, id)).orderBy(asc(payments.paidAt)),
  ]);
  const paidInr = pays.reduce((s, p) => s + p.amountInr, 0);
  return { invoice: inv, student: student ?? null, items, payments: pays, paidInr, balanceInr: inv.totalInr - paidInr };
}
