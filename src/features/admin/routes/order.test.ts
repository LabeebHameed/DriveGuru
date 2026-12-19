import { describe, expect, it } from "vitest";
import { moveInOrder } from "./order";

describe("moveInOrder", () => {
  it("swaps with the neighbour", () => {
    expect(moveInOrder(["a", "b", "c"], "b", "up")).toEqual(["b", "a", "c"]);
    expect(moveInOrder(["a", "b", "c"], "b", "down")).toEqual(["a", "c", "b"]);
  });
  it("stays put at the ends and for unknown ids", () => {
    expect(moveInOrder(["a", "b"], "a", "up")).toEqual(["a", "b"]);
    expect(moveInOrder(["a", "b"], "b", "down")).toEqual(["a", "b"]);
    expect(moveInOrder(["a", "b"], "x", "down")).toEqual(["a", "b"]);
  });
  it("does not mutate its input", () => {
    const ids = ["a", "b"];
    moveInOrder(ids, "a", "down");
    expect(ids).toEqual(["a", "b"]);
  });
});
