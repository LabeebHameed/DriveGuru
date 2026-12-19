import { describe, expect, it } from "vitest"
import { matchesSearch, pick } from "./list"

describe("matchesSearch", () => {
  it("matches any field, ignoring case and surrounding spaces", () => {
    expect(matchesSearch(" PRIYA ", "Priya Nair", "9876543210")).toBe(true)
    expect(matchesSearch("9876", "Priya Nair", "9876543210")).toBe(true)
    expect(matchesSearch("ka 01", "Car 1", "KA 01 AB 1234")).toBe(true)
  })
  it("ignores null fields and matches everything when the query is empty", () => {
    expect(matchesSearch("x", null, undefined)).toBe(false)
    expect(matchesSearch(undefined, "a")).toBe(true)
    expect(matchesSearch("  ", "a")).toBe(true)
  })
})

describe("pick", () => {
  it("takes the first of an array and drops empty values", () => {
    expect(pick(["a", "b"])).toBe("a")
    expect(pick("")).toBeUndefined()
    expect(pick(undefined)).toBeUndefined()
  })
})
