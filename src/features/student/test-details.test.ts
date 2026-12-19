import { expect, test } from "vitest";
import { type LicenceRecord, testStatus } from "./test-details";

function exampleRecord(issued: string, vehicle: string): LicenceRecord {
  const day = new Date(issued);
  const afterDays = (days: number) => new Date(day.getTime() + days * 86400000).toISOString().slice(0, 10);
  const expiry = new Date(issued);
  expiry.setUTCMonth(day.getUTCMonth() + 6, 1);
  const last = new Date(Date.UTC(expiry.getUTCFullYear(), expiry.getUTCMonth() + 1, 0));
  expiry.setUTCDate(Math.min(day.getUTCDate(), last.getUTCDate()));
  return {
    stage: "test_booked", issued, learnerDate: issued,
    expires: expiry.toISOString().slice(0, 10), eligible: afterDays(30),
    finalDate: afterDays(35), attempts: 0, vehicle,
  };
}

const record = exampleRecord("2026-08-31", "Swift");

test("test dates follow the school wait and calendar-month expiry rules", () => {
  expect(record.eligible).toBe("2026-09-30");
  expect(record.expires).toBe("2027-02-28");
  expect(testStatus(record, "2026-10-05").final).toBe("Today");
  expect(testStatus(record, "2026-10-06").final).toBe("Awaiting result");
});

test("licence status handles retests, invalid dates and completed tests", () => {
  expect(testStatus({ ...record, stage: "test_failed" }, "2026-10-06").final).toBe("Retest needed");
  expect(testStatus({ ...record, finalDate: "2026-09-01" }, "2026-09-01").final).toBe("Check booking");
  expect(testStatus(record, "2027-03-01").final).toBe("On hold");
  expect(testStatus({ ...record, stage: "dl_issued" }, "2027-03-01").final).toBe("Passed");
});
