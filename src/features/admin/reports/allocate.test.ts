import { describe, expect, it } from "vitest";
import { allocatePayment, firstTryPassRate } from "./allocate";

describe("allocatePayment", () => {
  it("splits pro-rata and always sums to the payment", () => {
    const items = [
      { category: "course_fee" as const, amountInr: 10500, gstApplicable: true },
      { category: "govt_fee" as const, amountInr: 1350, gstApplicable: false },
    ];
    const out = allocatePayment(13740, items, 18);
    expect(out).toEqual({ course_fee: 12390, govt_fee: 1350 });
    const partial = allocatePayment(5001, items, 18);
    expect((partial.course_fee ?? 0) + (partial.govt_fee ?? 0)).toBe(5001);
  });
  it("merges lines of the same category", () => {
    const out = allocatePayment(1180, [
      { category: "extra_lesson", amountInr: 500, gstApplicable: true },
      { category: "extra_lesson", amountInr: 500, gstApplicable: true },
    ], 18);
    expect(out).toEqual({ extra_lesson: 1180 });
  });
  it("handles empty invoices", () => {
    expect(allocatePayment(100, [], 18)).toEqual({});
  });
});

describe("firstTryPassRate", () => {
  it("counts first-attempt passes among those who took the test", () => {
    const r = firstTryPassRate([
      { stage: "dl_issued", attempts: 1 },
      { stage: "test_passed", attempts: 2 },
      { stage: "test_failed", attempts: 1 },
      { stage: "ll_issued", attempts: 0 },
    ]);
    expect(r).toEqual({ passedFirstTry: 1, tookTest: 3, pct: 33 });
  });
  it("only counts tests taken in the period", () => {
    const period = { start: "2026-12-01", end: "2027-01-01" };
    const r = firstTryPassRate(
      [
        { stage: "test_passed", attempts: 1, testDate: "2026-12-10" },
        { stage: "dl_issued", attempts: 1, testDate: "2026-11-20" },
        { stage: "test_failed", attempts: 1, testDate: null, updatedAt: new Date(2026, 11, 15, 10) },
        { stage: "test_failed", attempts: 1, testDate: null, updatedAt: new Date(2026, 10, 15, 10) },
        { stage: "test_passed", attempts: 1, testDate: "2027-01-01" },
        { stage: "ll_issued", attempts: 0, testDate: "2026-12-12" },
      ],
      period,
    );
    expect(r).toEqual({ passedFirstTry: 1, tookTest: 2, pct: 50 });
    expect(firstTryPassRate([{ stage: "test_passed", attempts: 1 }], period).tookTest).toBe(0);
  });
  it("is null with no test takers", () => {
    expect(firstTryPassRate([]).pct).toBeNull();
  });
});

it("keeps a failed first attempt in its original month through rebooking and a later pass", () => {
  const firstTestOn = "2026-12-28";
  const period = { start: "2026-12-01", end: "2027-01-01" };
  for (const stage of ["test_booked", "test_passed", "dl_issued"]) {
    const data = [{ stage, attempts: stage === "test_booked" ? 1 : 2, firstTestOn, testDate: "2027-01-05" }];
    expect(firstTryPassRate(data, period)).toEqual({ passedFirstTry: 0, tookTest: 1, pct: 0 });
    expect(firstTryPassRate(data, { start: period.end, end: "2027-02-01" }).tookTest).toBe(0);
  }
});
