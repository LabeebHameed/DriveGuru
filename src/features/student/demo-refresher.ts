// Run with the local dev server stopped: node --import tsx src/features/student/demo-refresher.ts
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses, enrollments, lessons, users } from "@/db/schema";
import { hashPassword } from "@/server/auth/password";
import { schoolBounds } from "./report";

if (process.env.DATABASE_URL || process.env.NODE_ENV === "production") {
  throw new Error("Demo accounts are for local PGlite only.");
}

const db = await getDb();
const email = "refresher.student@driveguru.test";
await db.transaction(async tx => {
  const [course] = await tx.select().from(courses)
    .where(and(eq(courses.name, "Refresher"), isNull(courses.lessonCount)));
  const [instructor] = await tx.select().from(users)
    .where(and(eq(users.email, "dawn.instructor@driveguru.test"), eq(users.role, "instructor")));
  if (!course || !instructor) throw new Error("Missing demo refresher course or instructor.");
  const [student] = await tx.insert(users).values({
    name: "Riya", email, role: "student", passwordHash: await hashPassword("driveguru"),
  }).onConflictDoNothing({ target: users.email }).returning();
  if (!student) return;
  const [enrollment] = await tx.insert(enrollments)
    .values({ studentId: student.id, courseId: course.id }).returning();
  if (!enrollment) throw new Error("Could not enrol demo student.");
  const busy = await tx.select().from(lessons).where(eq(lessons.status, "scheduled"));
  const tomorrow = schoolBounds().end.getTime();
  for (let hour = 9; hour <= 42; hour++) {
    if (hour % 24 < 9 || hour % 24 > 18) continue;
    const start = tomorrow + hour * 3600000;
    if (busy.some(row => row.startsAt.getTime() < start + course.lessonMinutes * 60000 &&
      row.startsAt.getTime() + row.durationMinutes * 60000 > start)) continue;
    await tx.insert(lessons).values({
      enrollmentId: enrollment.id, instructorId: instructor.id,
      startsAt: new Date(start), durationMinutes: course.lessonMinutes,
      stops: { label: "Deccan Gymkhana", pickup: [73.841, 18.516], drop: [73.841, 18.516] },
    });
    break;
  }
});
await db.$client.close();
