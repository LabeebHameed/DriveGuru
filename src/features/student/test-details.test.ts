import { expect, test } from "vitest";
import { demoTests, testStatus } from "./test-details";

const record = demoTests("2026-08-31", "Swift");

test("the demo follows the school wait and calendar-month expiry rules", () => {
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
