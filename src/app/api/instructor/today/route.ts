import { and, eq, gte, inArray, lt } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses, enrollments, lessonNotes, lessons } from "@/db/schema";
import { lessonsLeft } from "@/features/student/lessons-left";
import { apiAuth } from "@/server/auth/api";
import { queryLessons } from "../../_lib/lessons";

export const dynamic = "force-dynamic";

/** Today's lessons for the signed-in instructor, with pickup, learner phone, progress and the learner's last note. */
export async function GET() {
  const auth = await apiAuth(["instructor"]);
  if (auth instanceof Response) return auth;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  const today = await queryLessons(and(eq(lessons.instructorId, auth.sub), gte(lessons.startsAt, start), lt(lessons.startsAt, end)));
  const enrollmentIds = [...new Set(today.map((l) => l.enrollmentId).filter((id): id is string => !!id))];

  const db = await getDb();
  const [courseRows, history] = enrollmentIds.length
    ? await Promise.all([
        db
          .select({ id: enrollments.id, lessonCount: courses.lessonCount })
          .from(enrollments)
          .innerJoin(courses, eq(courses.id, enrollments.courseId))
          .where(inArray(enrollments.id, enrollmentIds)),
        db
          .select({ enrollmentId: lessons.enrollmentId, status: lessons.status, lateCancel: lessons.lateCancel, startsAt: lessons.startsAt, overall: lessonNotes.overall, remarks: lessonNotes.remarks })
          .from(lessons)
          .leftJoin(lessonNotes, eq(lessonNotes.lessonId, lessons.id))
          .where(inArray(lessons.enrollmentId, enrollmentIds)),
      ])
    : [[], []];

  return Response.json({
    date: start.toISOString(),
    lessons: today.map((l) => {
      const mine = history.filter((h) => h.enrollmentId === l.enrollmentId);
      const done = mine.filter((h) => h.status === "completed").length;
      const counted = mine.filter((h) => (h.status === "cancelled" && h.lateCancel) || h.status === "no_show").length;
      const lessonCount = courseRows.find((c) => c.id === l.enrollmentId)?.lessonCount ?? null;
      const last = mine
        .filter((h) => h.overall != null && h.startsAt < l.startsAt)
        .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime())[0];
      return {
        ...l,
        progress: lessonsLeft(lessonCount, done + counted),
        lastNote: last ? { at: last.startsAt, overall: last.overall, remarks: last.remarks } : null,
      };
    }),
  });
}
