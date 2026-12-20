"use server";

import { and, eq, inArray, notExists } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { lessons, enrollments, pickups } from "@/db/schema";
import { requireRole } from "@/server/auth/session";
import { checkIns } from "@/features/student/check-in";

const point=z.tuple([z.number().min(-180).max(180),z.number().min(-85).max(85)]);
const schema=z.object({label:z.string().trim().min(1).max(100),pickup:point,drop:point});

export async function saveStops(id:string, input:unknown) {
  const {sub}=await requireRole("student");
  const result=schema.safeParse(input);
  if (!z.uuid().safeParse(id).success || !result.success) return "Check the landmark and map pins.";
  if ((await checkIns.current(sub))?.lesson===id) return "Pickup has already started.";
  const db=await getDb();
  const mine=db.select({id:enrollments.id}).from(enrollments)
    .where(and(eq(enrollments.studentId,sub),eq(enrollments.status,"active")));
  const changed=await db.update(lessons).set({stops:result.data}).where(and(
    eq(lessons.id,id),eq(lessons.status,"scheduled"),inArray(lessons.enrollmentId,mine),
    notExists(db.select().from(pickups).where(eq(pickups.lesson,id)))
  )).returning({id:lessons.id});
  if (!changed.length) return "This lesson is no longer editable.";
  revalidatePath("/student/home");
  revalidatePath("/instructor");
  return "";
}
