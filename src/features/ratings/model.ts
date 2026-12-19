import { z } from "zod";

export const axes = {
  confidence: "Confidence",
  decision_making: "Decision making",
  independence: "Independence",
  consistency: "Consistency",
  awareness: "Awareness",
};
export type Axis = keyof typeof axes;
export const keys = Object.keys(axes) as Axis[];
export const scores = z.record(z.enum(keys as [Axis, ...Axis[]]), z.number().int().min(1).max(5));
export type Scores = Record<Axis, number>;
export const grade = (n: number) => "EDCBA"[n - 1];

export function assessment(skills: Record<string, number> | null) {
  if (!skills) return null;
  const result = scores.safeParse(Object.fromEntries(keys.map(key => [key, skills[key]])));
  return result.success ? result.data : null;
}
