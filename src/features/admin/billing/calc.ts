/** Pure billing-list helpers (no DB). */
export type InvoiceRow = {
  id: string;
  number: string;
  studentId: string;
  studentName: string;
  issuedAt: Date;
  dueOn: string | null;
  totalInr: number;
  paidInr: number;
  balanceInr: number;
  status: "unpaid" | "partial" | "paid" | "void";
  methods: string[];
};

export type InvoiceFilter = { status?: string; method?: string };

export function filterInvoices(rows: InvoiceRow[], f: InvoiceFilter): InvoiceRow[] {
  return rows.filter((r) => (!f.status || r.status === f.status) && (!f.method || r.methods.includes(f.method)));
}

/** Billed / collected / outstanding. Void invoices are ignored. */
export function invoiceTotals(rows: InvoiceRow[]) {
  let billedInr = 0;
  let collectedInr = 0;
  let outstandingInr = 0;
  for (const r of rows) {
    if (r.status === "void") continue;
    billedInr += r.totalInr;
    collectedInr += r.paidInr;
    outstandingInr += Math.max(0, r.balanceInr);
  }
  return { billedInr, collectedInr, outstandingInr };
}

/** Invoices with money still owed, biggest balance first. */
export function owingList(rows: InvoiceRow[]): InvoiceRow[] {
  return rows.filter((r) => r.status !== "void" && r.balanceInr > 0).sort((a, b) => b.balanceInr - a.balanceInr);
}

/** Splits GST into CGST + SGST halves (the odd paisa-rupee goes to SGST). */
export function splitGst(gstInr: number) {
  const cgst = Math.floor(gstInr / 2);
  return { cgstInr: cgst, sgstInr: gstInr - cgst };
}

/** Splits a payment across invoices in the order given (oldest first): each gets at most its balance. */
export function allocatePayment<T extends { balance: number }>(open: T[], amountInr: number): { item: T; amountInr: number }[] {
  const out: { item: T; amountInr: number }[] = [];
  let left = amountInr;
  for (const item of open) {
    if (left <= 0) break;
    const part = Math.min(left, item.balance);
    if (part > 0) out.push({ item, amountInr: part });
    left -= part;
  }
  return out;
}
