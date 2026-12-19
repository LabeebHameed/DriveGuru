import { expect, it } from "vitest";
import { initials } from "./initials";

it("takes the first and last initial", () => {
  expect(initials("Anjali Krishnan")).toBe("AK");
  expect(initials("  ravi  kumar  menon ")).toBe("RM");
  expect(initials("Meera")).toBe("M");
  expect(initials("")).toBe("?");
});
