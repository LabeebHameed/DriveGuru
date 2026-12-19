import "server-only";
import { courseDriveMinutes } from "@/server/routing/drive-minutes";
import { isRunning } from "@/server/routing/running";
import { ymd } from "@/server/scheduling/rules";
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db/client";
import { courses, enrollments, invoices, leads, lessonNotes, lessons, licenceCases, payments, practiceTestBookings, practiceTests, studentDocuments, users, vehicles } from "@/db/schema";
import { lessonsLeft } from "@/features/student/lessons-left";
import { balanceDue, countLessonsUsed, documentsStatus, learnerState, readyForTest } from "./logic";

/** Courses, instructors and vehicles for the pickers on enquiry / learner forms. */
export async function getFormOptions() {
  const db = await getDb();
  const [courseRows, instructorRows, vehicleRows] = await Promise.all([
    db.select().from(courses).where(eq(courses.active, true)).orderBy(asc(courses.name)),
    db
      .select({ id: users.id, name: users.name, gender: users.gender, shift: users.shift })
      .from(users)
      .where(and(eq(users.role, "instructor"), eq(users.active, true)))
      .orderBy(asc(users.name)),
    db.select().from(vehicles).orderBy(asc(vehicles.name)),
  ]);
  // Only running vehicles are offered: available, with insurance, PUC and fitness in date.
  const today = ymd(new Date());
  const running = vehicleRows.filter((v) => isRunning(v, today)).map((v) => ({ id: v.id, name: v.name, type: v.type, regNumber: v.regNumber, status: v.status }));
  return { courses: courseRows, instructors: instructorRows, vehicles: running };
}

function escapeLike(term: string) {
  return term.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export type StudentRow = Awaited<ReturnType<typeof listStudents>>[number];

/** Searchable learner list with course progress, licence stage, balance and documents status. */
export async function listStudents(q?: string) {
  const db = await getDb();
  const term = q?.trim();
  const like = term ? `%${escapeLike(term)}%` : null;
  const students = await db
    .select()
    .from(users)
    .where(and(eq(users.role, "student"), like ? or(ilike(users.name, like), ilike(users.phone, like), ilike(users.email, like)) : undefined))
    .orderBy(asc(users.name));
  if (!students.length) return [];
  const ids = students.map((s) => s.id);

  const enrolRows = await db
    .select({ enrollment: enrollments, course: courses })
    .from(enrollments)
    .innerJoin(courses, eq(enrollments.courseId, courses.id))
    .where(inArray(enrollments.studentId, ids))
    .orderBy(desc(enrollments.createdAt));
  const enrolIds = enrolRows.map((e) => e.enrollment.id);
  const [lessonRows, licenceRows, invoiceRows, paymentRows, docRows, testRows] = await Promise.all([
    enrolIds.length
      ? db.select({ enrollmentId: lessons.enrollmentId, startsAt: lessons.startsAt, kind: lessons.kind, status: lessons.status, lateCancel: lessons.lateCancel }).from(lessons).where(inArray(lessons.enrollmentId, enrolIds))
      : [],
    db.select({ studentId: licenceCases.studentId, stage: licenceCases.stage }).from(licenceCases).where(inArray(licenceCases.studentId, ids)),
    db.select({ studentId: invoices.studentId, total: invoices.totalInr }).from(invoices).where(and(inArray(invoices.studentId, ids), inArray(invoices.status, ["unpaid", "partial", "paid"]))),
    db.select({ studentId: payments.studentId, amount: payments.amountInr }).from(payments).where(inArray(payments.studentId, ids)),
    db.select({ studentId: studentDocuments.studentId, type: studentDocuments.type }).from(studentDocuments).where(inArray(studentDocuments.studentId, ids)),
    db.select({ studentId: practiceTests.studentId, score: practiceTests.score, total: practiceTests.total, takenAt: practiceTests.takenAt }).from(practiceTests).where(inArray(practiceTests.studentId, ids)),
  ]);

  return students.map((s) => {
    const mine = enrolRows.filter((e) => e.enrollment.studentId === s.id);
    const primary = mine.find((e) => e.enrollment.status === "active") ?? mine[0];
    const used = primary ? countLessonsUsed(lessonRows.filter((l) => l.enrollmentId === primary.enrollment.id)) : 0;
    const invoiced = invoiceRows.filter((i) => i.studentId === s.id).reduce((a, i) => a + i.total, 0);
    const paid = paymentRows.filter((p) => p.studentId === s.id).reduce((a, p) => a + p.amount, 0);
    return {
      student: s,
      activeEnrollment: primary?.enrollment.status === "active" ? primary.enrollment.id : null,
      next: lessonRows.filter(l => l.status === "scheduled" && l.startsAt >= new Date() && mine.some(e => e.enrollment.id === l.enrollmentId))
        .sort((a,b) => +a.startsAt - +b.startsAt)[0]?.startsAt,
      state: learnerState(s.active, mine.map((e) => e.enrollment.status)),
      course: primary?.course ?? null,
      progress: primary ? lessonsLeft(primary.course.lessonCount, used) : null,
      licenceStage: licenceRows.find((l) => l.studentId === s.id)?.stage ?? null,
      balanceInr: balanceDue(invoiced, paid),
      documents: documentsStatus(docRows.filter((d) => d.studentId === s.id)),
      // Ready and still to take the real test: someone who already passed is not "ready" any more.
      ready: !["test_passed", "dl_issued"].includes(licenceRows.find((l) => l.studentId === s.id)?.stage ?? "") && readyForTest(testRows.filter((t) => t.studentId === s.id)),
    };
  });
}

/** Everything about one learner for the history page. */
export async function getStudentDetail(id: string) {
  const db = await getDb();
  const [student] = await db.select().from(users).where(and(eq(users.id, id), eq(users.role, "student")));
  if (!student) return null;

  const instructor = alias(users, "instructor");
  const [enrolRows, docs, tests, licence, invoiceRows, leadRows, options] = await Promise.all([
    db
      .select({ enrollment: enrollments, course: courses, instructorName: instructor.name, vehicleName: vehicles.name })
      .from(enrollments)
      .innerJoin(courses, eq(enrollments.courseId, courses.id))
      .leftJoin(instructor, eq(enrollments.instructorId, instructor.id))
      .leftJoin(vehicles, eq(enrollments.vehicleId, vehicles.id))
      .where(eq(enrollments.studentId, id))
      .orderBy(desc(enrollments.createdAt)),
    db
      .select({ id: studentDocuments.id, type: studentDocuments.type, fileName: studentDocuments.fileName, verified: studentDocuments.verified, uploadedAt: studentDocuments.uploadedAt, isImage: sql<boolean>`${studentDocuments.fileUrl} like 'data:image/%'` })
      .from(studentDocuments)
      .where(eq(studentDocuments.studentId, id))
      .orderBy(desc(studentDocuments.uploadedAt)),
    db.select().from(practiceTests).where(eq(practiceTests.studentId, id)).orderBy(desc(practiceTests.takenAt)),
    db.select().from(licenceCases).where(eq(licenceCases.studentId, id)).then((r) => r[0] ?? null),
    db.select().from(invoices).where(eq(invoices.studentId, id)).orderBy(desc(invoices.issuedAt)),
    db.select({ id: leads.id, name: leads.name, source: leads.source, createdAt: leads.createdAt }).from(leads).where(eq(leads.studentId, id)),
    getFormOptions(),
  ]);

  const enrolIds = enrolRows.map((e) => e.enrollment.id);
  const leadIds = leadRows.map((l) => l.id);
  const lessonScope = [enrolIds.length ? inArray(lessons.enrollmentId, enrolIds) : undefined, leadIds.length ? inArray(lessons.leadId, leadIds) : undefined].filter(Boolean);
  const lessonInstructor = alias(users, "lesson_instructor");
  const lessonRows = lessonScope.length
    ? await db
        .select({
          lesson: lessons,
          instructorName: lessonInstructor.name,
          vehicleName: vehicles.name,
          note: lessonNotes,
        })
        .from(lessons)
        .innerJoin(lessonInstructor, eq(lessons.instructorId, lessonInstructor.id))
        .leftJoin(vehicles, eq(lessons.vehicleId, vehicles.id))
        .leftJoin(lessonNotes, eq(lessonNotes.lessonId, lessons.id))
        .where(or(...lessonScope))
        .orderBy(desc(lessons.startsAt))
    : [];

  const invoiceIds = invoiceRows.map((i) => i.id);
  const paymentRows = invoiceIds.length ? await db.select().from(payments).where(inArray(payments.invoiceId, invoiceIds)).orderBy(desc(payments.paidAt)) : [];
  const invoiceList = invoiceRows.map((inv) => {
    const paid = paymentRows.filter((p) => p.invoiceId === inv.id).reduce((a, p) => a + p.amountInr, 0);
    return { ...inv, paidInr: paid, balanceInr: inv.status === "void" ? 0 : balanceDue(inv.totalInr, paid) };
  });

  const enrolments = enrolRows.map((e) => ({
    ...e,
    progress: lessonsLeft(e.course.lessonCount, countLessonsUsed(lessonRows.filter((l) => l.lesson.enrollmentId === e.enrollment.id).map((l) => l.lesson))),
    /** Minutes at the wheel over the course: logged where there is a log, else booked. */
    driveMinutes: courseDriveMinutes(
      lessonRows.filter((l) => l.lesson.enrollmentId === e.enrollment.id).map((l) => l.lesson),
      { lessonCount: e.course.lessonCount, lessonMinutes: e.course.lessonMinutes },
    ),
  }));

  return {
    student,
    enrolments,
    documents: docs,
    documentsStatus: documentsStatus(docs),
    lessons: lessonRows,
    notes: lessonRows.flatMap((l) => (l.note ? [l.note] : [])),
    practiceTests: tests,
    ready: readyForTest(tests),
    licence,
    invoices: invoiceList,
    payments: paymentRows,
    balanceInr: invoiceList.reduce((a, i) => a + i.balanceInr, 0),
    leads: leadRows,
    options,
  };
}

/** The stored data URL for a document, for the file download route. */
export async function getDocumentFile(studentId: string, docId: string) {
  const db = await getDb();
  const [row] = await db
    .select({ fileUrl: studentDocuments.fileUrl, fileName: studentDocuments.fileName, type: studentDocuments.type, studentName: users.name })
    .from(studentDocuments)
    .innerJoin(users, eq(users.id, studentDocuments.studentId))
    .where(and(eq(studentDocuments.id, docId), eq(studentDocuments.studentId, studentId)));
  return row ?? null;
}

/** Practice tests scheduled for this learner that they have not taken yet, soonest first. */
export async function getPendingPracticeTests(studentId: string) {
  const db = await getDb();
  return db
    .select({ id: practiceTestBookings.id, scheduledFor: practiceTestBookings.scheduledFor })
    .from(practiceTestBookings)
    .where(and(eq(practiceTestBookings.studentId, studentId), isNull(practiceTestBookings.completedAt)))
    .orderBy(asc(practiceTestBookings.scheduledFor));
}
