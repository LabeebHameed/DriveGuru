import "server-only";
import { and, asc, eq, gte, lt, lte, ne } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db/client";
import { courses, enrollments, instructorLeave, lessons, users, vehicles } from "@/db/schema";
import { ymd } from "@/server/scheduling/rules";
import { findDayIssues } from "./day-issues";

/** Everything the /admin/schedule day view needs. */
export async function getDaySchedule(day: Date) {
  const db = await getDb();
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const key = ymd(start);
  const student = alias(users, "student");
  const instructor = alias(users, "instructor");

  const [instructors, leave, fleet, dayLessons, enrollmentRows] = await Promise.all([
    db.select({ id: users.id, name: users.name, shift: users.shift }).from(users).where(and(eq(users.role, "instructor"), eq(users.active, true))).orderBy(asc(users.name)),
    db
      .select({ instructorId: instructorLeave.instructorId, reason: instructorLeave.reason })
      .from(instructorLeave)
      .where(and(lte(instructorLeave.fromDate, key), gte(instructorLeave.toDate, key))),
    db
      .select({ id: vehicles.id, name: vehicles.name, type: vehicles.type, regNumber: vehicles.regNumber, status: vehicles.status })
      .from(vehicles)
      .where(ne(vehicles.status, "retired"))
      .orderBy(asc(vehicles.name)),
    db
      .select({
        lesson: lessons,
        student: student.name,
        instructor: instructor.name,
        vehicle: vehicles.name,
        course: courses.name,
      })
      .from(lessons)
      .leftJoin(enrollments, eq(enrollments.id, lessons.enrollmentId))
      .leftJoin(student, eq(student.id, enrollments.studentId))
      .leftJoin(courses, eq(courses.id, enrollments.courseId))
      .innerJoin(instructor, eq(instructor.id, lessons.instructorId))
      .leftJoin(vehicles, eq(vehicles.id, lessons.vehicleId))
      .where(and(gte(lessons.startsAt, start), lt(lessons.startsAt, end)))
      .orderBy(asc(lessons.startsAt)),
    db
      .select({ id: enrollments.id, student: users.name, course: courses.name })
      .from(enrollments)
      .innerJoin(users, eq(users.id, enrollments.studentId))
      .innerJoin(courses, eq(courses.id, enrollments.courseId))
      .where(eq(enrollments.status, "active"))
      .orderBy(asc(users.name)),
  ]);

  const onLeave = new Map(leave.map((l) => [l.instructorId, l.reason]));
  const unavailable = new Set(fleet.filter((v) => v.status !== "available").map((v) => v.id));
  const rows = dayLessons.map((r) => ({
    ...r.lesson,
    student: r.student ?? "Trial learner",
    instructorName: r.instructor,
    vehicleName: r.vehicle,
    courseName: r.course,
  }));
  const issues = findDayIssues(rows, { instructorsOnLeave: new Set(onLeave.keys()), unavailableVehicles: unavailable });

  return {
    instructors: instructors.map((i) => ({ ...i, onLeave: onLeave.has(i.id), leaveReason: onLeave.get(i.id) ?? null })),
    vehicles: fleet,
    lessons: rows,
    issues,
    enrollments: enrollmentRows,
    counters: {
      lessons: rows.filter((l) => l.status === "scheduled" || l.status === "completed").length,
      attention: issues.size,
      pickups: rows.filter((l) => l.status === "scheduled" && l.pickupAddress).length,
    },
  };
}

export type DaySchedule = Awaited<ReturnType<typeof getDaySchedule>>;
