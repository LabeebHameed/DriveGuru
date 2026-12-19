import { describe, expect, it } from "vitest";
import { computeInvoice, invoiceStatus } from "./gst";

describe("computeInvoice", () => {
  it("adds 18% GST on school fees but not on government fees", () => {
    const inv = computeInvoice([
      { description: "Car + Licence", category: "course_fee", quantity: 1, unitPriceInr: 10500 },
      { description: "RTO fees", category: "govt_fee", quantity: 1, unitPriceInr: 1350 },
    ]);
    expect(inv.subtotalInr).toBe(10500);
    expect(inv.gstInr).toBe(1890);
    expect(inv.govtFeeInr).toBe(1350);
    expect(inv.totalInr).toBe(13740);
  });
  it("derives status from payments", () => {
    expect(invoiceStatus(100, 0)).toBe("unpaid");
    expect(invoiceStatus(100, 50)).toBe("partial");
    expect(invoiceStatus(100, 100)).toBe("paid");
  });
});
