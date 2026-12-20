"use server";

import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { courses, enrollments, lessons, users, vehicles, pickups } from "@/db/schema";
import { requireRole } from "@/server/auth/session";
import { checkIns } from "@/features/student/check-in";
import { localSlots, validDay, type Period, type Slot } from "@/features/student/schedule";
import { schoolDay } from "@/features/student/report";

const request = z.object({
  id: z.uuid(), original: z.iso.datetime(), day: z.string().refine(validDay),
  localMove: z.iso.datetime().optional(),
});

type Result =
  | { mode: "error"; message: string }
  | { mode: "school"; enrollmentId: string; busy: Period[] }
  | { mode: "local"; slots: Slot[] }
  | { mode: "saved" };

export async function scheduleOptions(input: z.input<typeof request>): Promise<Result> {
  const { sub } = await requireRole("student");
  const parsed = request.safeParse(input);
  if (!parsed.success || parsed.data.day < schoolDay(new Date())) {
    return { mode: "error", message: "Select today or a future date." };
  }
  const { id, original, day, localMove } = parsed.data;
  const db = await getDb();
  const local = !("vehicleId" in lessons);
  const result = await db.transaction(async (tx): Promise<Result> => {
    if (local && localMove) await tx.execute(sql`LOCK TABLE lessons IN SHARE ROW EXCLUSIVE MODE`);
    const [row] = await tx.select({
      enrollmentId: enrollments.id, instructorId: lessons.instructorId,
      instructorName: users.name, type: courses.vehicleType,
      startsAt: lessons.startsAt, durationMinutes: lessons.durationMinutes,
    }).from(lessons)
      .innerJoin(enrollments, eq(lessons.enrollmentId, enrollments.id))
      .innerJoin(courses, eq(enrollments.courseId, courses.id))
      .innerJoin(users, eq(lessons.instructorId, users.id))
      .where(and(eq(lessons.id, id), eq(enrollments.studentId, sub),
        eq(enrollments.status, "active"), eq(lessons.status, "scheduled")));
    if (!row || row.startsAt.toISOString() !== original || row.startsAt.getTime() <= Date.now()) {
      return { mode: "error", message: "This lesson has changed or already started. Refresh your schedule." };
    }
    const [ride] = await tx.select({ lesson: pickups.lesson }).from(pickups).where(eq(pickups.lesson, id));
    if (ride) return { mode: "error", message: "Check-in is already underway for this lesson." };
    const check = await checkIns.current(sub, tx);
    if (check?.lesson === id && check.phase !== "declined") {
      return { mode: "error", message: "Pickup is active for this lesson. Contact your instructor to change it." };
    }
    const start = new Date(day + "T00:00:00+05:30");
    const end = new Date(start.getTime() + 86400000);
    const bookings = await tx.select({
      startsAt: lessons.startsAt, durationMinutes: lessons.durationMinutes,
      instructor: lessons.instructorId, student: enrollments.studentId, type: courses.vehicleType,
    }).from(lessons)
      .leftJoin(enrollments, eq(lessons.enrollmentId, enrollments.id))
      .leftJoin(courses, eq(enrollments.courseId, courses.id))
      .where(and(ne(lessons.id, id), inArray(lessons.status, ["scheduled", "completed"]),
        sql`${lessons.startsAt} < ${end.toISOString()}::timestamptz`,
        sql`${lessons.startsAt} + ${lessons.durationMinutes} * interval '1 minute' > ${start.toISOString()}::timestamptz`,
        local ? undefined : eq(enrollments.studentId, sub)));
    const busy = bookings.filter(b => b.student === sub || b.instructor === row.instructorId || b.type === row.type)
      .map(b => ({ startsAt: b.startsAt.toISOString(), durationMinutes: b.durationMinutes }));
    if (!local) return { mode: "school", enrollmentId: row.enrollmentId, busy };

    const [vehicle] = await tx.select({ id: vehicles.id }).from(vehicles)
      .where(and(eq(vehicles.type, row.type), eq(vehicles.status, "available"),
        sql`(${vehicles.instructor} is null or ${vehicles.instructor} = ${row.instructorId})`));
    const slots = vehicle ? localSlots(day, {
      startsAt: original, durationMinutes: row.durationMinutes,
      instructorId: row.instructorId, instructorName: row.instructorName, vehicleId: vehicle.id,
    }, busy, Date.now()) : [];
    if (!localMove) return { mode: "local", slots };
    if (!slots.some(slot => slot.startsAt === localMove)) {
      return { mode: "error", message: "That time is unavailable. Refresh the times and choose another." };
    }
    await tx.update(lessons).set({ startsAt: new Date(localMove) }).where(eq(lessons.id, id));
    return { mode: "saved" };
  });
  if (result.mode === "saved") revalidatePath("/student", "layout");
  return result;
}
