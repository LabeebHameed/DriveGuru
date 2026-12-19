import { describe, expect, it } from "vitest";
import { allocatePayment, filterInvoices, invoiceTotals, owingList, splitGst, type InvoiceRow } from "./calc";

const row = (o: Partial<InvoiceRow>): InvoiceRow => ({
  id: "i", number: "FG-1", studentId: "s", studentName: "A", issuedAt: new Date(), dueOn: null,
  totalInr: 1000, paidInr: 0, balanceInr: 1000, status: "unpaid", methods: [], ...o,
});

describe("billing calc", () => {
  const rows = [
    row({ id: "1", totalInr: 1000, paidInr: 400, balanceInr: 600, status: "partial", methods: ["cash"] }),
    row({ id: "2", totalInr: 500, paidInr: 500, balanceInr: 0, status: "paid", methods: ["upi"] }),
    row({ id: "3", totalInr: 900, paidInr: 0, balanceInr: 900, status: "unpaid" }),
    row({ id: "4", totalInr: 700, paidInr: 0, balanceInr: 700, status: "void" }),
  ];
  it("totals ignore void invoices", () => {
    expect(invoiceTotals(rows)).toEqual({ billedInr: 2400, collectedInr: 900, outstandingInr: 1500 });
  });
  it("filters by status and method", () => {
    expect(filterInvoices(rows, { status: "paid" }).map((r) => r.id)).toEqual(["2"]);
    expect(filterInvoices(rows, { method: "cash" }).map((r) => r.id)).toEqual(["1"]);
  });
  it("lists owing invoices by balance", () => {
    expect(owingList(rows).map((r) => r.id)).toEqual(["3", "1"]);
  });
  it("splits GST", () => {
    expect(splitGst(1890)).toEqual({ cgstInr: 945, sgstInr: 945 });
    expect(splitGst(5)).toEqual({ cgstInr: 2, sgstInr: 3 });
  });
});

describe("allocatePayment", () => {
  const open = [{ id: "a", balance: 300 }, { id: "b", balance: 500 }];
  it("fills the oldest invoice first and spills over", () => {
    expect(allocatePayment(open, 400).map((a) => [a.item.id, a.amountInr])).toEqual([["a", 300], ["b", 100]]);
  });
  it("stays within the first invoice when it covers the amount", () => {
    expect(allocatePayment(open, 200).map((a) => [a.item.id, a.amountInr])).toEqual([["a", 200]]);
  });
});
