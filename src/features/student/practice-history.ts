import type { Question } from "./practice";

/** Finished attempts are saved to the school (POST /api/practice-tests); this copy on the device is the offline fallback and feeds Weakest. */
export const HISTORY_KEY = "dg-practice-history";
const KEEP = 50;

type Tally = [correct: number, total: number];

/** One finished attempt: the score, plus how it split between sign questions and rules questions. */
export type Result = { at: number; score: number; total: number; signs: Tally; rules: Tally };

const isTally = (value: unknown): value is Tally =>
  Array.isArray(value) && value.length === 2 && value.every(n => Number.isInteger(n) && n >= 0);

function isResult(value: unknown): value is Result {
  if (typeof value !== "object" || value === null) return false;
  const r = value as Record<string, unknown>;
  return Number.isFinite(r.at) && Number.isInteger(r.score) && Number.isInteger(r.total) && (r.total as number) > 0
    && isTally(r.signs) && isTally(r.rules);
}

/** Read the stored list, ignoring anything that is not a well-formed result. */
export function parseHistory(raw: string | null): Result[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter(isResult) : [];
  } catch {
    return [];
  }
}

/** The stored list with `result` added (newest last, capped). */
export function appendResult(raw: string | null, result: Result) {
  return JSON.stringify([...parseHistory(raw), result].slice(-KEEP));
}

export function toResult(paper: Question[], answers: (number | null)[], at: number): Result {
  const signs: Tally = [0, 0];
  const rules: Tally = [0, 0];
  paper.forEach((q, i) => {
    const tally = q.sign ? signs : rules;
    tally[1]++;
    if (answers[i] === q.correct) tally[0]++;
  });
  return { at, score: signs[0] + rules[0], total: paper.length, signs, rules };
}

/** Best attempt, attempt count and the weaker question type over every attempt (null on a tie or no data). */
export function summarise(history: Result[]) {
  let best: Result | null = null;
  const signs: Tally = [0, 0];
  const rules: Tally = [0, 0];
  for (const result of history) {
    if (!best || result.score / result.total > best.score / best.total) best = result;
    signs[0] += result.signs[0]; signs[1] += result.signs[1];
    rules[0] += result.rules[0]; rules[1] += result.rules[1];
  }
  let weakest: "Road signs" | "Traffic rules" | null = null;
  if (signs[1] > 0 && rules[1] > 0) {
    const a = signs[0] / signs[1];
    const b = rules[0] / rules[1];
    if (a !== b) weakest = a < b ? "Road signs" : "Traffic rules";
  }
  return { best, attempts: history.length, weakest };
}

type ServerAttempt = { score: number; total: number };

/**
 * Stats for the practice card. Best and Attempts come from the school's record when it could be read;
 * the server stores only score and total, so Weakest (signs vs rules) always comes from this device.
 */
export function practiceStats(server: ServerAttempt[] | null, local: Result[]) {
  const onDevice = summarise(local);
  if (!server) return onDevice;
  let best: ServerAttempt | null = null;
  for (const t of server) if (t.total > 0 && (!best || t.score / t.total > best.score / best.total)) best = t;
  return { best, attempts: server.length, weakest: onDevice.weakest };
}
