import { describe, expect, it } from "vitest";
import { questions } from "./practice";
import { appendResult, parseHistory, practiceStats, summarise, toResult, type Result } from "./practice-history";

const result = (score: number, signs: [number, number], rules: [number, number]): Result =>
  ({ at: 1, score, total: 15, signs, rules });

describe("toResult", () => {
  it("scores signs and rules separately, counting timeouts as wrong", () => {
    const paper = [questions.find(q => q.sign)!, questions.find(q => !q.sign)!, questions.find(q => !q.sign)!];
    const out = toResult(paper, [paper[0]!.correct, null, paper[2]!.correct], 5);
    expect(out).toEqual({ at: 5, score: 2, total: 3, signs: [1, 1], rules: [1, 2] });
  });
});

describe("parseHistory", () => {
  it("is empty for missing, broken or malformed data", () => {
    expect(parseHistory(null)).toEqual([]);
    expect(parseHistory("{nope")).toEqual([]);
    expect(parseHistory('{"a":1}')).toEqual([]);
    expect(parseHistory(JSON.stringify([{ at: 1 }, result(9, [2, 4], [7, 11])]))).toEqual([result(9, [2, 4], [7, 11])]);
  });

  it("appends and keeps only the latest 50", () => {
    let raw: string | null = null;
    for (let i = 0; i < 55; i++) raw = appendResult(raw, { ...result(9, [2, 4], [7, 11]), at: i });
    const list = parseHistory(raw);
    expect(list).toHaveLength(50);
    expect(list.at(-1)!.at).toBe(54);
  });
});

describe("summarise", () => {
  it("shows nothing for an empty history", () => {
    expect(summarise([])).toEqual({ best: null, attempts: 0, weakest: null });
  });

  it("finds the best attempt and the weaker question type", () => {
    const out = summarise([result(8, [1, 4], [7, 11]), result(12, [3, 4], [9, 11])]);
    expect(out.best!.score).toBe(12);
    expect(out.attempts).toBe(2);
    expect(out.weakest).toBe("Road signs");
  });

  it("names no weakest type on a tie", () => {
    expect(summarise([result(8, [2, 4], [6, 11])]).weakest).toBe("Road signs");
    expect(summarise([result(10, [2, 4], [6, 12])]).weakest).toBeNull();
  });
});

describe("practiceStats", () => {
  const local = [result(10, [2, 5], [8, 10])];

  it("reads best and attempts from the school record and weakest from the device", () => {
    const stats = practiceStats([{ score: 9, total: 15 }, { score: 14, total: 15 }, { score: 12, total: 15 }], local);
    expect(stats.best).toEqual({ score: 14, total: 15 });
    expect(stats.attempts).toBe(3);
    expect(stats.weakest).toBe("Road signs");
  });

  it("falls back to this device when the school record is unavailable", () => {
    expect(practiceStats(null, local)).toEqual(summarise(local));
  });

  it("is empty with no attempts", () => {
    expect(practiceStats([], [])).toEqual({ best: null, attempts: 0, weakest: null });
  });
});
