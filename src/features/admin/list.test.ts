import { describe, expect, it } from "vitest"
import { matchesSearch, pageBounds, pick } from "./list"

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

describe("pageBounds", () => {
  it("keeps a partial last page within the filtered results", () => {
    expect(pageBounds(23, "3")).toEqual({ start: 20, end: 23, current: 3, pages: 3 })
    expect(pageBounds(17, "3")).toEqual({ start: 10, end: 17, current: 2, pages: 2 })
  })
  it("handles empty results, invalid input and exact multiples", () => {
    expect(pageBounds(0, undefined)).toEqual({ start: 0, end: 0, current: 1, pages: 0 })
    for (const value of ["negative", "-2", "0", undefined]) {
      expect(pageBounds(20, value)).toEqual({ start: 0, end: 10, current: 1, pages: 2 })
    }
  })
})
