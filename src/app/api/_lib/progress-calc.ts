/** Pure maths for the learner progress payload. */
import { PRACTICE_PASS_PCT, READY_STREAK } from "@/server/domain/skills";

export type PracticeResult = { score: number; total: number; takenAt: Date };

export const passed = (t: { score: number; total: number }) => t.total > 0 && (t.score / t.total) * 100 >= PRACTICE_PASS_PCT;

/** Ready for the real test: the last READY_STREAK practice tests (newest by date) all pass. */
export function readyForTest(tests: PracticeResult[]): boolean {
  const latest = [...tests].sort((a, b) => b.takenAt.getTime() - a.takenAt.getTime()).slice(0, READY_STREAK);
  return latest.length >= READY_STREAK && latest.every(passed);
}

export type SkillSummary = { skill: string; average: number; latest: number; samples: number };

/** Average and latest rating per skill from lesson notes (oldest first or any order; `at` decides latest). */
export function summariseSkills(notes: { at: Date; skills: Record<string, number> }[]): SkillSummary[] {
  const byTime = [...notes].sort((a, b) => a.at.getTime() - b.at.getTime());
  const acc = new Map<string, { sum: number; n: number; latest: number }>();
  for (const note of byTime) {
    for (const [skill, rating] of Object.entries(note.skills)) {
      const cur = acc.get(skill) ?? { sum: 0, n: 0, latest: rating };
      acc.set(skill, { sum: cur.sum + rating, n: cur.n + 1, latest: rating });
    }
  }
  return [...acc.entries()].map(([skill, v]) => ({ skill, average: Math.round((v.sum / v.n) * 10) / 10, latest: v.latest, samples: v.n }));
}
