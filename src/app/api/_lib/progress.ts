import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses, enrollments, lessonNotes, lessons, licenceCases, practiceTests, users } from "@/db/schema";
import { lessonsLeft } from "@/features/student/lessons-left";
import { PRACTICE_PASS_PCT, READY_STREAK } from "@/server/domain/skills";
import { courseDriveMinutes, todayDriveMinutes } from "@/server/routing/drive-minutes";
import { passed, readyForTest, summariseSkills } from "./progress-calc";

/** The learner progress payload. Shared by the student app, instructors, admin and the parent view. */
export async function getStudentProgress(studentId: string) {
  const db = await getDb();
  const [student] = await db
    .select({ id: users.id, name: users.name, guardianName: users.guardianName })
    .from(users)
    .where(and(eq(users.id, studentId), eq(users.role, "student")));
  if (!student) return null;

  const [current] = await db
    .select({ enrollment: enrollments, course: courses })
    .from(enrollments)
    .innerJoin(courses, eq(courses.id, enrollments.courseId))
    .where(eq(enrollments.studentId, studentId))
    .orderBy(asc(enrollments.status), desc(enrollments.createdAt))
    .limit(1);

  const enrollmentIds = (await db.select({ id: enrollments.id }).from(enrollments).where(eq(enrollments.studentId, studentId))).map((e) => e.id);
  const counted = enrollmentIds.length
    ? await db
        .select({
          status: lessons.status,
          lateCancel: lessons.lateCancel,
          enrollmentId: lessons.enrollmentId,
          kind: lessons.kind,
          startsAt: lessons.startsAt,
          durationMinutes: lessons.durationMinutes,
          driveStartedAt: lessons.driveStartedAt,
          driveEndedAt: lessons.driveEndedAt,
        })
        .from(lessons)
        .where(inArray(lessons.enrollmentId, enrollmentIds))
    : [];
  const mine = current ? counted.filter((l) => l.enrollmentId === current.enrollment.id) : [];
  const completed = mine.filter((l) => l.status === "completed").length;
  const lateCancelled = mine.filter((l) => l.status === "cancelled" && l.lateCancel).length;
  const noShows = mine.filter((l) => l.status === "no_show").length;
  const scheduled = mine.filter((l) => l.status === "scheduled").length;
  const left = lessonsLeft(current?.course.lessonCount ?? null, completed + lateCancelled + noShows);

  const todayKey = new Date().toDateString();
  const driveMinutes = {
    today: todayDriveMinutes(mine.filter((l) => l.startsAt.toDateString() === todayKey)),
    course: courseDriveMinutes(mine, { lessonCount: current?.course.lessonCount ?? null, lessonMinutes: current?.course.lessonMinutes ?? 45 }),
  };

  const notes = enrollmentIds.length
    ? await db
        .select({
          lessonId: lessonNotes.lessonId,
          at: lessons.startsAt,
          instructor: users.name,
          overall: lessonNotes.overall,
          skills: lessonNotes.skills,
          remarks: lessonNotes.remarks,
        })
        .from(lessonNotes)
        .innerJoin(lessons, eq(lessons.id, lessonNotes.lessonId))
        .innerJoin(users, eq(users.id, lessonNotes.instructorId))
        .where(inArray(lessons.enrollmentId, enrollmentIds))
        .orderBy(desc(lessons.startsAt))
    : [];

  const tests = await db.select().from(practiceTests).where(eq(practiceTests.studentId, studentId)).orderBy(desc(practiceTests.takenAt));
  const [licence] = await db.select().from(licenceCases).where(eq(licenceCases.studentId, studentId));

  return {
    student: { id: student.id, name: student.name },
    course: current
      ? { enrollmentId: current.enrollment.id, name: current.course.name, vehicleType: current.course.vehicleType, status: current.enrollment.status }
      : null,
    lessons: {
      total: left.total,
      done: completed,
      /** Late cancellations and no-shows still use up a lesson. */
      lateCancelled,
      noShows,
      scheduled,
      left: left.left,
    },
    /** Minutes at the wheel: today (booked and logged) and over the course (done of total). */
    driveMinutes,
    skills: summariseSkills(notes.map((n) => ({ at: n.at, skills: n.skills }))),
    recentNotes: notes.slice(0, 5).map((n) => ({ lessonId: n.lessonId, at: n.at, instructor: n.instructor, overall: n.overall, skills: n.skills, remarks: n.remarks })),
    practiceTests: {
      passMarkPct: PRACTICE_PASS_PCT,
      streakNeeded: READY_STREAK,
      readyForTest: readyForTest(tests),
      history: tests.slice(0, 10).map((t) => ({ id: t.id, score: t.score, total: t.total, takenAt: t.takenAt, passed: passed(t) })),
    },
    licence: licence
      ? {
          stage: licence.stage,
          llNumber: licence.llNumber,
          llIssuedOn: licence.llIssuedOn,
          llExpiresOn: licence.llExpiresOn,
          testEligibleFrom: licence.testEligibleFrom,
          testDate: licence.testDate,
          attempts: licence.attempts,
        }
      : null,
  };
}
