import { describe, expect, it } from "vitest";
import { metricsToCsv } from "./csv";

describe("metricsToCsv", () => {
  it("escapes commas and quotes and covers each section", () => {
    const csv = metricsToCsv({
      label: "15 Dec – 21 Dec",
      incomeInr: 1000, schoolFeesInr: 850, gstInr: 150,
      byCategory: { course_fee: 900, extra_lesson: 100, licence_service: 0, refresher: 0, govt_fee: 0 },
      byMethod: { cash: 400, card: 0, upi: 600 },
      perCourse: [{ name: 'Car, "Plus"', amountInr: 1000 }],
      billedInr: 2000, collectedInr: 1000, outstandingInr: 1000, lessonsDelivered: 4,
      vehicles: [{ id: "v", name: "Swift", regNumber: "KL47", fuelInr: 100, serviceInr: 0, repairInr: 0, breakdownCount: 2, approvedInr: 0, totalInr: 100, lessons: 4, costPerLessonInr: 25 }],
      passRate: { passedFirstTry: 1, tookTest: 2, pct: 50 },
      enquiries: { created: 2, converted: 1, ratePct: 50, bySource: [{ source: "call", created: 2, converted: 1 }] },
      newLearners: 1,
    });
    expect(csv).toContain('"Car, ""Plus"""');
    expect(csv).toContain("Income by method (INR),UPI,600");
    expect(csv).toContain("Vehicle cost per lesson (INR),Swift (KL47),25");
    expect(csv).toContain("Licence,First-try pass rate in period (%),50");
    expect(csv).toContain("Licence,Took the test in period,2");
    expect(csv).toContain("Breakdowns,Swift (KL47),2");
    expect(csv).toContain("Income,School fees collected excluding GST and RTO (INR),850");
    expect(csv.split("\n")[0]).toBe("Section,Item,Value");
  });
});
