import { describe, expect, it } from "vitest";
import { learnerSchema } from "./schema";

const id = "3f2b8c1e-6d5a-4c3b-9e1f-0a1b2c3d4e5f";
const base = { name: "Asha Rao", phone: "9876543210", email: "Asha@Example.com", courseId: id };

describe("learnerSchema", () => {
  it("lowercases the email, defaults the method and parses numbers", () => {
    const r = learnerSchema.parse({ ...base, initialAmount: "6196", wantsFemaleInstructor: "on" });
    expect(r).toMatchObject({ email: "asha@example.com", method: "cash", initialAmount: 6196, wantsFemaleInstructor: true, hasLearnerLicence: false });
  });
  it("requires an email for the login", () => {
    expect(learnerSchema.safeParse({ ...base, email: undefined }).success).toBe(false);
  });
  it("rejects a malformed LL issue date", () => {
    expect(learnerSchema.safeParse({ ...base, llIssuedOn: "21/12/2026" }).success).toBe(false);
  });
});
