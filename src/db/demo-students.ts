import { eq } from "drizzle-orm";
import type { Db } from "./client";
import { courses, enrollments, lessons, users } from "./schema";
import { schoolBounds } from "../features/student/report";
import { hashPassword } from "../server/auth/password";

// Fictional contacts and illustrative Pune pickup points, in longitude/latitude order.
const students = [
  ["Anu Rao", "", 0, 0],
  ["Arjun Shah", "Deccan Gymkhana", 73.841, 18.516],
  ["Neha Patil", "FC Road", 73.8415, 18.523],
  ["Kabir Joshi", "Shivajinagar", 73.851, 18.531],
  ["Meera Nair", "JM Road", 73.846, 18.522],
  ["Rohan Das", "Kothrud", 73.811, 18.507],
  ["Sara Khan", "Karve Road", 73.832, 18.507],
  ["Aditya Roy", "Nal Stop", 73.829, 18.508],
  ["Isha Jain", "Erandwane", 73.834, 18.509],
  ["Vivek Menon", "Model Colony", 73.838, 18.535],
] as const;

export async function addDemoStudents(db: Db) {
  const [sam] = await db.select().from(users).where(eq(users.email, "sam.instructor@driveguru.test"));
  const [course] = await db.select().from(courses).where(eq(courses.name, "Car Learner"));
  if (sam?.role !== "instructor" || !course) throw Error("Missing Sam or Car Learner");
  const tomorrow = schoolBounds().end.getTime();
  await db.transaction(async tx => {
    for (const [i, [name, label, lon, lat]] of students.entries()) {
      const email = name.split(" ")[0]!.toLowerCase() + ".student@driveguru.test";
      const [student] = await tx.insert(users).values({
        name, email, role: "student", phone: "00000000" + (10 + i),
        passwordHash: await hashPassword("driveguru"),
      }).onConflictDoNothing({ target: users.email }).returning();
      if (!student) continue;
      const [entry] = await tx.insert(enrollments).values({ studentId: student.id, courseId: course.id }).returning();
      await tx.insert(lessons).values({
        enrollmentId: entry!.id, instructorId: sam.id, durationMinutes: course.lessonMinutes,
        startsAt: new Date(tomorrow + (9 + i) * 3600000),
        stops: label ? { label, pickup: [lon, lat], drop: [lon, lat] } : null,
      });
    }
  });
}
