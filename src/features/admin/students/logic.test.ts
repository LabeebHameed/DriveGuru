import { describe, expect, it } from "vitest";
import { balanceDue, countLessonsUsed, documentsStatus, enrolmentInvoiceLines, enrolmentTotal, halfOf, initialLicenceCase, inStageFilter, inStudentView, learnerState, parseStageFilter, parseStudentView, readyForTest, summariseSkills, weakestSkills } from "./logic";

const t = (score: number, day: number) => ({ score, total: 10, takenAt: new Date(2026, 0, day) });

describe("documentsStatus", () => {
  it("needs id, address proof and photo", () => {
    expect(documentsStatus([{ type: "id_proof" }, { type: "photo" }])).toEqual({ complete: false, missing: ["address_proof"] });
    expect(documentsStatus([{ type: "id_proof" }, { type: "photo" }, { type: "address_proof" }, { type: "other" }]).complete).toBe(true);
  });
});

describe("countLessonsUsed", () => {
  it("counts completed and late-cancelled course lessons only", () => {
    expect(
      countLessonsUsed([
        { kind: "course", status: "completed", lateCancel: false },
        { kind: "course", status: "cancelled", lateCancel: true },
        { kind: "course", status: "cancelled", lateCancel: false },
        { kind: "course", status: "scheduled", lateCancel: false },
        { kind: "extra", status: "completed", lateCancel: false },
      ]),
    ).toBe(2);
  });
});

describe("balanceDue", () => {
  it("never goes negative", () => {
    expect(balanceDue(1000, 400)).toBe(600);
    expect(balanceDue(1000, 1200)).toBe(0);
  });
});

describe("readyForTest", () => {
  it("needs the last 3 tests to pass", () => {
    expect(readyForTest([t(7, 1), t(8, 2), t(9, 3)])).toBe(true);
    expect(readyForTest([t(2, 1), t(8, 2), t(9, 3), t(6, 4)])).toBe(true);
    expect(readyForTest([t(9, 1), t(9, 2), t(5, 3)])).toBe(false);
    expect(readyForTest([t(9, 1), t(9, 2)])).toBe(false);
  });
});

describe("summariseSkills", () => {
  const summary = summariseSkills([
    { createdAt: new Date(2026, 0, 1), skills: { steering: 2, braking: 4 } },
    { createdAt: new Date(2026, 0, 3), skills: { steering: 3 } },
    { createdAt: new Date(2026, 0, 2), skills: { steering: 1 } },
  ]);
  it("averages and takes the latest by date", () => {
    const steering = summary.find((s) => s.key === "steering")!;
    expect(steering).toMatchObject({ average: 2, latest: 3, count: 3 });
    expect(summary.find((s) => s.key === "braking")?.average).toBe(4);
    expect(summary.find((s) => s.key === "highway")).toBeUndefined();
  });
  it("flags weak skills", () => {
    expect(weakestSkills(summary)).toEqual(["steering"]);
  });
});

describe("enrolmentInvoiceLines", () => {
  it("adds a govt fee line when set", () => {
    const lines = enrolmentInvoiceLines({ name: "Car + Licence", priceInr: 10500, govtFeeInr: 1000, lessonCount: 20 });
    expect(lines.map((l) => l.category)).toEqual(["course_fee", "govt_fee"]);
    expect(enrolmentTotal({ name: "Car + Licence", priceInr: 10500, govtFeeInr: 1000, lessonCount: 20 })).toBe(10500 + 1890 + 1000);
  });
  it("bills refresher per lesson", () => {
    const [line] = enrolmentInvoiceLines({ name: "Refresher", priceInr: 700, govtFeeInr: 0, lessonCount: null }, 5);
    expect(line).toMatchObject({ category: "refresher", quantity: 5, unitPriceInr: 700 });
  });
  it("halves", () => expect(halfOf(12391)).toBe(6196));
});

describe("initialLicenceCase", () => {
  it("starts at docs_pending without an LL", () => {
    expect(initialLicenceCase({ hasLearnerLicence: false }).stage).toBe("docs_pending");
    expect(initialLicenceCase({ hasLearnerLicence: true }).stage).toBe("docs_pending");
  });
  it("derives dates from the LL issue date", () => {
    expect(initialLicenceCase({ hasLearnerLicence: true, llIssuedOn: "2026-01-01", llNumber: "KA123" })).toMatchObject({
      stage: "ll_issued",
      llNumber: "KA123",
      testEligibleFrom: "2026-01-31",
      llExpiresOn: "2026-07-01",
    });
  });
});

describe("learnerState", () => {
  it("is active with a live enrolment or none yet", () => {
    expect(learnerState(true, ["completed", "active"])).toBe("active");
    expect(learnerState(true, [])).toBe("active");
  });
  it("is completed once nothing is live but a course was finished", () => {
    expect(learnerState(true, ["cancelled", "completed"])).toBe("completed");
  });
  it("is inactive when switched off or only cancelled", () => {
    expect(learnerState(false, ["active"])).toBe("inactive");
    expect(learnerState(true, ["cancelled"])).toBe("inactive");
  });
});

describe("student views", () => {
  it("falls back to active for unknown values", () => {
    expect(parseStudentView("enquiries")).toBe("enquiries");
    expect(parseStudentView("nope")).toBe("active");
    expect(parseStudentView(undefined)).toBe("active");
  });
  it("filters learners by state or dues", () => {
    const row = { state: "completed" as const, balanceInr: 500 };
    expect(inStudentView("active", row)).toBe(false);
    expect(inStudentView("completed", row)).toBe(true);
    expect(inStudentView("dues", row)).toBe(true);
    expect(inStudentView("all", row)).toBe(true);
    expect(inStudentView("enquiries", row)).toBe(false);
  });
});

describe("stage filter", () => {
  const row = (licenceStage: string | null, complete: boolean, ready = false) => ({ licenceStage, documents: { complete }, ready });
  it("parses only known stages and 'ready'", () => {
    expect(parseStageFilter("test_booked")).toBe("test_booked");
    expect(parseStageFilter("ready")).toBe("ready");
    expect(parseStageFilter("nope")).toBeNull();
    expect(parseStageFilter(undefined)).toBeNull();
  });
  it("matches on the effective stage and the ready flag", () => {
    expect(inStageFilter(null, row(null, false))).toBe(true);
    expect(inStageFilter("docs_collected", row("docs_pending", true))).toBe(true);
    expect(inStageFilter("docs_pending", row(null, false))).toBe(true);
    expect(inStageFilter("ll_issued", row("test_booked", true))).toBe(false);
    expect(inStageFilter("ready", row("ll_issued", true, true))).toBe(true);
    expect(inStageFilter("ready", row("ll_issued", true, false))).toBe(false);
  });
});
