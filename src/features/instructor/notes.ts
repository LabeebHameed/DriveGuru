import { z } from "zod";
import { SKILLS, type SkillKey } from "@/server/domain/skills";
import type { SkillSummary } from "@/app/api/_lib/progress-calc";

const rating = z.number().int().min(1).max(5);
const skillKeys = Object.keys(SKILLS) as [SkillKey, ...SkillKey[]];

/** Body for saving a lesson's notes: the same shape the notes API accepts. */
export const notesInput = z.object({
  skills: z.partialRecord(z.enum(skillKeys), rating),
  overall: rating,
  remarks: z.string().trim().max(2000).optional(),
});
export type NotesInput = z.infer<typeof notesInput>;

export const skillLabel = (key: string) => SKILLS[key as SkillKey] ?? key.replace(/_/g, " ");

/** Skills the learner struggles with: average under 3.5, worst first, at most `limit`. */
export function weakestSkills(skills: SkillSummary[], limit = 3): string[] {
  return skills
    .filter((s) => s.average < 3.5)
    .sort((a, b) => a.average - b.average || a.skill.localeCompare(b.skill))
    .slice(0, limit)
    .map((s) => skillLabel(s.skill));
}

/** "Needs work: reverse parking, hill start", or a neutral line when there are no ratings yet. */
export function needsWorkText(skills: SkillSummary[], limit = 3): string {
  if (!skills.length) return "No skill ratings yet";
  const weak = weakestSkills(skills, limit).map((s) => s.toLowerCase());
  return weak.length ? `Needs work: ${weak.join(", ")}` : "No weak skills so far";
}

/** Practised skills with their ratings (unrated chips default to 3), ready for the API. Unpractised skills are dropped. */
export function buildSkills(practised: SkillKey[], ratings: Partial<Record<SkillKey, number>>): Partial<Record<SkillKey, number>> {
  return Object.fromEntries(practised.map((k) => [k, ratings[k] ?? 3])) as Partial<Record<SkillKey, number>>;
}

/** Case-insensitive name match, or phone match ignoring spaces, dashes and a +91 prefix. */
export function matchesLearner(q: string, name: string, phone: string | null): boolean {
  const term = q.trim().toLowerCase();
  if (!term) return true;
  if (name.toLowerCase().includes(term)) return true;
  const digits = term.replace(/\D/g, "");
  if (digits.length < 3 || !phone) return false;
  return phone.replace(/\D/g, "").includes(digits.replace(/^91(?=\d{10})/, ""));
}
