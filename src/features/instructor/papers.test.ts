import { expect, it } from "vitest";
import { paperStatus } from "./papers";

it("warns when a paper is due within 30 days or expired", () => {
  expect(paperStatus("2026-12-31", "2026-12-19")).toEqual({ text: "12 days left", tone: "warn" });
  expect(paperStatus("2026-12-19", "2026-12-19").tone).toBe("warn");
  expect(paperStatus("2026-12-01", "2026-12-19")).toEqual({ text: "Expired", tone: "warn" });
});
it("shows the month for papers that are fine", () => {
  expect(paperStatus("2037-08-14", "2026-12-19")).toEqual({ text: "Aug 2037", tone: "ok" });
  expect(paperStatus(null, "2026-12-19").tone).toBe("none");
});
