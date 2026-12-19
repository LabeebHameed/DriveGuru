import { describe, expect, it } from "vitest";
import { leadSchema } from "./enquiries/schema";
import { learnerSchema } from "./students/schema";

const id = "3f2b8c1e-6d5a-4c3b-9e1f-0a1b2c3d4e5f";
const learner = { name: "Asha Rao", phone: "9876543210", email: "asha@example.com", courseId: id };
const lead = { name: "Asha Rao", phone: "9876543210", source: "call" };
const inside = { pickupLat: "10.2252", pickupLng: "76.1948" };
const outside = { pickupLat: "10.3074", pickupLng: "76.3317" }; // Chalakudy, ~16 km

describe("pickup point on the learner form", () => {
  it("accepts a pin inside the service area and parses it to numbers", () => {
    expect(learnerSchema.parse({ ...learner, ...inside })).toMatchObject({ pickupLat: 10.2252, pickupLng: 76.1948, outsideAreaOverride: false });
  });
  it("accepts no pin at all", () => {
    expect(learnerSchema.safeParse(learner).success).toBe(true);
  });
  it("refuses a pin outside the area", () => {
    const r = learnerSchema.safeParse({ ...learner, ...outside });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toMatch(/service area/);
  });
  it("accepts a pin outside the area when the admin ticks the override", () => {
    expect(learnerSchema.safeParse({ ...learner, ...outside, outsideAreaOverride: "on" }).success).toBe(true);
  });
  it("refuses a pin with only one coordinate", () => {
    expect(learnerSchema.safeParse({ ...learner, pickupLat: "10.2" }).success).toBe(false);
  });
});

describe("pickup point on the enquiry form", () => {
  it("refuses outside the area unless overridden", () => {
    expect(leadSchema.safeParse({ ...lead, ...outside }).success).toBe(false);
    expect(leadSchema.safeParse({ ...lead, ...outside, outsideAreaOverride: "on" }).success).toBe(true);
    expect(leadSchema.safeParse({ ...lead, ...inside }).success).toBe(true);
  });
});
