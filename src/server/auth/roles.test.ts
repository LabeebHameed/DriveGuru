import { describe, expect, it } from "vitest";
import { canAccess, homeForRole, isRole } from "./roles";

describe("homeForRole", () => {
  it("maps each role to its area", () => {
    expect(homeForRole("admin")).toBe("/admin");
    expect(homeForRole("instructor")).toBe("/instructor");
    expect(homeForRole("student")).toBe("/student");
  });
});

describe("canAccess", () => {
  it("allows a role into its own area and subpaths", () => {
    expect(canAccess("student", "/student")).toBe(true);
    expect(canAccess("student", "/student/lessons")).toBe(true);
    expect(canAccess("admin", "/admin/users")).toBe(true);
  });

  it("blocks a role from other areas", () => {
    expect(canAccess("student", "/admin")).toBe(false);
    expect(canAccess("student", "/instructor/today")).toBe(false);
    expect(canAccess("instructor", "/student")).toBe(false);
    expect(canAccess("instructor", "/admin/x")).toBe(false);
  });

  it("allows shared paths and does not match lookalikes", () => {
    expect(canAccess("student", "/")).toBe(true);
    expect(canAccess("student", "/administrator")).toBe(true);
  });
});

describe("isRole", () => {
  it("accepts only known roles", () => {
    expect(isRole("admin")).toBe(true);
    expect(isRole("root")).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });
});
