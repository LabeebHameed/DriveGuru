"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { courses } from "@/db/schema";
import { requireRole } from "@/server/auth/session";
import { firstError, formToObject } from "../students/form-data";
import type { FormState } from "../students/form-state";
import { courseSchema } from "./schema";

export async function updateCourse(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("admin");
  const parsed = courseSchema.safeParse(formToObject(formData));
  if (!parsed.success) return firstError(parsed.error);
  const { id, lessonCount, description, ...rest } = parsed.data;
  const db = await getDb();
  await db
    .update(courses)
    .set({ ...rest, lessonCount: lessonCount ?? null, description: description ?? null })
    .where(eq(courses.id, id));
  revalidatePath("/admin/courses");
  revalidatePath("/admin/students");
  return { ok: true, message: "Course saved." };
}
