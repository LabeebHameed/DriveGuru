import { describe, expect, it } from "vitest";
import { leaveSchema } from "./schema";

const id = "3f2b8c1e-6d5a-4c3b-9e1f-0a1b2c3d4e5f";

describe("leaveSchema", () => {
  it("accepts a single day and a range", () => {
    expect(leaveSchema.safeParse({ instructorId: id, fromDate: "2026-12-21", toDate: "2026-12-21" }).success).toBe(true);
    expect(leaveSchema.safeParse({ instructorId: id, fromDate: "2026-12-21", toDate: "2026-12-24", reason: "Sick" }).success).toBe(true);
  });
  it("rejects an end before the start", () => {
    expect(leaveSchema.safeParse({ instructorId: id, fromDate: "2026-12-24", toDate: "2026-12-21" }).success).toBe(false);
  });
});
