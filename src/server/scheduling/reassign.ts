import "server-only";
import { and, asc, eq, gte, isNull, lt } from "drizzle-orm";
import { getDb } from "@/db/client";
import { enrollments, lessons, users, vehicles } from "@/db/schema";
import { formatDateTime } from "@/lib/format";
import { notify } from "@/server/notify";
import { isRunning } from "@/server/routing/running";
import { ymd } from "./rules";
import { findConflicts } from "./conflicts";

export type ReassignResult = { moved: number; unresolved: { lessonId: string; startsAt: Date; student: string }[] };

/** Scheduled lessons matching `where`, with the learner's name and preferences. */
async function scheduledLessons(where: ReturnType<typeof and>) {
  const db = await getDb();
  return db
    .select({
      lesson: lessons,
      studentId: enrollments.studentId,
      student: users.name,
      wantsFemale: enrollments.wantsFemaleInstructor,
    })
    .from(lessons)
    .leftJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
    .leftJoin(users, eq(users.id, enrollments.studentId))
    .where(and(eq(lessons.status, "scheduled"), where))
    .orderBy(asc(lessons.startsAt));
}

type Affected = Awaited<ReturnType<typeof scheduledLessons>>[number];

async function announce(row: Affected, newInstructorId: string, body: string) {
  const msg = { kind: "lesson_moved" as const, title: "Lesson updated", body, href: "/student" };
  if (row.studentId) await notify(row.studentId, msg);
  await notify(newInstructorId, { ...msg, href: "/instructor" });
}

/** Hand every scheduled lesson of an instructor on `day` to another free instructor at the same time. */
export async function reassignInstructor(instructorId: string, day: Date): Promise<ReassignResult> {
  const start = new Date(day);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  const db = await getDb();
  const affected = await scheduledLessons(and(eq(lessons.instructorId, instructorId), gte(lessons.startsAt, start), lt(lessons.startsAt, end)));
  const candidates = await db
    .select({ id: users.id, name: users.name, gender: users.gender })
    .from(users)
    .where(and(eq(users.role, "instructor"), eq(users.active, true)));

  const result: ReassignResult = { moved: 0, unresolved: [] };
  for (const row of affected) {
    const { lesson } = row;
    // Honour a female-instructor preference first, then anyone free.
    const ordered = candidates
      .filter((c) => c.id !== instructorId)
      .sort((a, b) => Number(row.wantsFemale && b.gender === "female") - Number(row.wantsFemale && a.gender === "female"));
    let replacement: (typeof ordered)[number] | null = null;
    for (const c of ordered) {
      if (row.wantsFemale && c.gender !== "female") continue;
      const conflicts = await findConflicts({
        startsAt: lesson.startsAt,
        durationMinutes: lesson.durationMinutes,
        instructorId: c.id,
        vehicleId: lesson.vehicleId,
        excludeLessonId: lesson.id,
      });
      if (!conflicts.length) {
        replacement = c;
        break;
      }
    }
    if (!replacement) {
      result.unresolved.push({ lessonId: lesson.id, startsAt: lesson.startsAt, student: row.student ?? "Trial learner" });
      continue;
    }
    await db.update(lessons).set({ instructorId: replacement.id }).where(eq(lessons.id, lesson.id));
    await announce(row, replacement.id, `Your lesson on ${formatDateTime(lesson.startsAt)} stays on time, with ${replacement.name} as your instructor.`);
    result.moved++;
  }
  return result;
}

/** Move every scheduled lesson of a vehicle from `fromDate` onward to another available vehicle of the same type. */
export async function reassignVehicle(vehicleId: string, fromDate: Date): Promise<{ moved: number; unresolved: { lessonId: string; startsAt: Date; student: string }[] }> {
  const db = await getDb();
  const [vehicle] = await db.select({ type: vehicles.type }).from(vehicles).where(eq(vehicles.id, vehicleId));
  if (!vehicle) return { moved: 0, unresolved: [] };

  // Lessons on a route are re-planned with their route (see `rerouteVehicle`); this moves the ones that are not.
  const affected = await scheduledLessons(and(eq(lessons.vehicleId, vehicleId), isNull(lessons.routeId), gte(lessons.startsAt, fromDate)));
  const today = ymd(fromDate);
  // Only vehicles that are running: available, with insurance, PUC and fitness in date.
  const replacements = (await db.select().from(vehicles).where(and(eq(vehicles.type, vehicle.type), eq(vehicles.status, "available")))).filter((v) => isRunning(v, today));

  const result: ReassignResult = { moved: 0, unresolved: [] };
  for (const row of affected) {
    const { lesson } = row;
    let replacement: (typeof replacements)[number] | null = null;
    for (const v of replacements) {
      if (v.id === vehicleId) continue;
      const conflicts = await findConflicts({
        startsAt: lesson.startsAt,
        durationMinutes: lesson.durationMinutes,
        instructorId: lesson.instructorId,
        vehicleId: v.id,
        excludeLessonId: lesson.id,
      });
      if (!conflicts.length) {
        replacement = v;
        break;
      }
    }
    if (!replacement) {
      result.unresolved.push({ lessonId: lesson.id, startsAt: lesson.startsAt, student: row.student ?? "Trial learner" });
      continue;
    }
    await db.update(lessons).set({ vehicleId: replacement.id }).where(eq(lessons.id, lesson.id));
    await announce(row, lesson.instructorId, `Your lesson on ${formatDateTime(lesson.startsAt)} stays on time, in ${replacement.name}.`);
    result.moved++;
  }
  return result;
}
