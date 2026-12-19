import { expect, it } from "vitest";
import { advance, createPaper, duration } from "./practice";

it("selects 15 distinct questions with four road signs", () => {
  const paper = createPaper();
  expect(new Set(paper).size).toBe(15);
  expect(paper.filter(q => q.sign)).toHaveLength(4);
  for (const q of paper) expect(q.choices[q.correct]).toBeTruthy();
});

it("locks in answers before the deadline and rejects late taps", () => {
  const attempt = { paper: createPaper(), answers: [], deadline: duration };
  expect(advance(attempt, duration - 1, 0).answers).toEqual([0]);
  expect(advance(attempt, duration, 0).answers).toEqual([null]);
  expect(advance(attempt, duration * 3).answers).toEqual([null, null, null]);
  expect(advance(attempt, duration * 20).answers).toHaveLength(15);
});
