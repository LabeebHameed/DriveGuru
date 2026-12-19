import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses, enrollments, users, vehicles } from "@/db/schema";

/** The enrollment a student acts on: the one they name (must be theirs), else their active one. */
export async function resolveEnrollment(studentId: string, enrollmentId?: string) {
  const db = await getDb();
  const [row] = await db
    .select({ id: enrollments.id, studentId: enrollments.studentId, status: enrollments.status })
    .from(enrollments)
    .where(enrollmentId ? and(eq(enrollments.id, enrollmentId), eq(enrollments.studentId, studentId)) : and(eq(enrollments.studentId, studentId), eq(enrollments.status, "active")))
    .orderBy(desc(enrollments.createdAt))
    .limit(1);
  return row ?? null;
}

/** Enrollments with their course, preferred instructor and vehicle (active first). */
export async function enrollmentsForStudent(studentId: string) {
  const db = await getDb();
  const rows = await db
    .select({ enrollment: enrollments, course: courses, instructorName: users.name, vehicleName: vehicles.name, vehicleReg: vehicles.regNumber })
    .from(enrollments)
    .innerJoin(courses, eq(courses.id, enrollments.courseId))
    .leftJoin(users, eq(users.id, enrollments.instructorId))
    .leftJoin(vehicles, eq(vehicles.id, enrollments.vehicleId))
    .where(eq(enrollments.studentId, studentId))
    .orderBy(asc(enrollments.status), desc(enrollments.createdAt));
  return rows.map((r) => ({
    id: r.enrollment.id,
    status: r.enrollment.status,
    course: {
      id: r.course.id,
      name: r.course.name,
      vehicleType: r.course.vehicleType,
      lessonCount: r.course.lessonCount,
      lessonMinutes: r.course.lessonMinutes,
      priceInr: r.course.priceInr,
      extraLessonPriceInr: r.course.extraLessonPriceInr,
      includesPickup: r.course.includesPickup,
      includesTheory: r.course.includesTheory,
      includesLicence: r.course.includesLicence,
    },
    instructor: r.enrollment.instructorId ? { id: r.enrollment.instructorId, name: r.instructorName } : null,
    vehicle: r.enrollment.vehicleId ? { id: r.enrollment.vehicleId, name: r.vehicleName, regNumber: r.vehicleReg } : null,
    pickupAddress: r.enrollment.pickupAddress,
    preferredTime: r.enrollment.preferredTime,
    wantsFemaleInstructor: r.enrollment.wantsFemaleInstructor,
    signedName: r.enrollment.signedName,
    signedAt: r.enrollment.signedAt,
    needsSignature: !r.enrollment.signedAt,
  }));
}
