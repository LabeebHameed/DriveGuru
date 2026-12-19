import { z } from "zod";
import type { FormState } from "./form-state";

/** FormData -> plain object. Blank strings become undefined; files are dropped. */
export function formToObject(formData: FormData): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value !== "string") continue;
    const v = value.trim();
    out[key] = v === "" ? undefined : v;
  }
  return out;
}

/** Checkbox: present ("on") = true. */
export const checkbox = z
  .string()
  .optional()
  .transform((v) => v === "on" || v === "true");

export const ymdString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date");
export const timeString = z.string().regex(/^\d{2}:\d{2}$/, "Use a valid time");
export const uuid = z.uuid();

/** Optional integer field (blank = undefined). */
export const optInt = z.preprocess((v) => (v === undefined || v === "" ? undefined : Number(v)), z.number().int().min(0).optional());
export const int = (min = 0) => z.preprocess((v) => (v === undefined || v === "" ? undefined : Number(v)), z.number("Enter a number").int().min(min));

export function firstError(error: z.ZodError): FormState {
  const issue = error.issues[0];
  const field = issue?.path.join(".");
  return { error: field ? `${field}: ${issue?.message}` : (issue?.message ?? "Invalid input") };
}
