import "server-only";
import { z } from "zod";
import { jsonError } from "@/server/auth/api";
import type { LessonResult } from "@/server/scheduling/booking";
import { conflictMessage } from "@/server/scheduling/conflicts";

const issues = (error: z.ZodError) => error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`);

/** Parse a JSON body. Returns the data, or a 400 response to return as-is. */
export async function readJson<S extends z.ZodType>(req: Request, schema: S): Promise<z.infer<S> | Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Body must be valid JSON.");
  }
  const parsed = schema.safeParse(body);
  return parsed.success ? parsed.data : jsonError("Invalid request.", 400, { issues: issues(parsed.error) });
}

/** Parse the query string. Returns the data, or a 400 response to return as-is. */
export function readQuery<S extends z.ZodType>(req: Request, schema: S): z.infer<S> | Response {
  const parsed = schema.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  return parsed.success ? parsed.data : jsonError("Invalid query.", 400, { issues: issues(parsed.error) });
}

/** A failed booking/move/cancel as JSON: 409 when it is a scheduling conflict (or no route can take the time), 400 otherwise. */
export function lessonFailure(result: Extract<LessonResult, { ok: false }>) {
  return jsonError(result.error, result.conflicts.length || result.next ? 409 : 400, {
    conflicts: result.conflicts.map((c) => ({ kind: c.kind, message: conflictMessage[c.kind] })),
    ...(result.next ? { nextTimes: result.next.map((n) => ({ startsAt: n.startsAt.toISOString(), label: n.label })) } : {}),
  });
}

export const uuid = z.uuid();
/** Accepts "2026-12-21", "2026-12-21T07:00" (server local time) or a full ISO string. */
export const dateInput = z.coerce.date();
