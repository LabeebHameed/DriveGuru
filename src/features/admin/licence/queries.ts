import "server-only";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses, enrollments, licenceCases, studentDocuments, users, vehicles } from "@/db/schema";
import { ymd } from "@/server/scheduling/rules";
import { docsComplete, effectiveStage, licenceAlerts, missingDocs, stageCounts, type LicenceRow, type Stage } from "./stages";

export type LearnerLicence = LicenceRow & {
  caseId: string | null;
  llNumber: string | null;
  llIssuedOn: string | null;
  testVehicleId: string | null;
  attempts: number;
  dlNumber: string | null;
  docs: string[];
  docsComplete: boolean;
  practiceVehicleId: string | null;
  courseName: string | null;
};

async function loadLearners(studentFilter?: string): Promise<LearnerLicence[]> {
  const db = await getDb();
  const students = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(and(eq(users.role, "student"), eq(users.active, true), studentFilter ? eq(users.id, studentFilter) : undefined))
    .orderBy(asc(users.name));
  if (!students.length) return [];
  const ids = students.map((s) => s.id);

  const [cases, docs, enrolls] = await Promise.all([
    db.select().from(licenceCases).where(inArray(licenceCases.studentId, ids)),
    db.select({ studentId: studentDocuments.studentId, type: studentDocuments.type }).from(studentDocuments).where(inArray(studentDocuments.studentId, ids)),
    db
      .select({ studentId: enrollments.studentId, vehicleId: enrollments.vehicleId, courseName: courses.name })
      .from(enrollments)
      .innerJoin(courses, eq(courses.id, enrollments.courseId))
      .where(inArray(enrollments.studentId, ids))
      .orderBy(desc(enrollments.createdAt)),
  ]);

  const caseBy = new Map(cases.map((c) => [c.studentId, c]));
  const docsBy = new Map<string, string[]>();
  for (const d of docs) docsBy.set(d.studentId, [...(docsBy.get(d.studentId) ?? []), d.type]);
  const enrollBy = new Map<string, (typeof enrolls)[number]>();
  for (const e of enrolls) if (!enrollBy.has(e.studentId)) enrollBy.set(e.studentId, e); // newest first

  return students.map((s) => {
    const c = caseBy.get(s.id);
    const types = docsBy.get(s.id) ?? [];
    const complete = docsComplete(types);
    const e = enrollBy.get(s.id);
    return {
      studentId: s.id,
      name: s.name,
      caseId: c?.id ?? null,
      stage: effectiveStage(c?.stage, complete),
      llNumber: c?.llNumber ?? null,
      llIssuedOn: c?.llIssuedOn ?? null,
      llExpiresOn: c?.llExpiresOn ?? null,
      testEligibleFrom: c?.testEligibleFrom ?? null,
      testDate: c?.testDate ?? null,
      testVehicleId: c?.testVehicleId ?? null,
      attempts: c?.attempts ?? 0,
      dlNumber: c?.dlNumber ?? null,
      docs: types,
      docsComplete: complete,
      practiceVehicleId: e?.vehicleId ?? null,
      courseName: e?.courseName ?? null,
    };
  });
}

export async function getLicenceBoard() {
  const today = ymd(new Date());
  const learners = await loadLearners();
  return { today, learners, counts: stageCounts(learners.map((l) => l.stage as Stage)), alerts: licenceAlerts(learners, today) };
}

export async function getLearnerLicence(studentId: string) {
  const db = await getDb();
  const [learner] = await loadLearners(studentId);
  if (!learner) return null;
  const vs = await db.select({ id: vehicles.id, name: vehicles.name, regNumber: vehicles.regNumber }).from(vehicles).orderBy(asc(vehicles.name));
  const [c] = await db.select({ notes: licenceCases.notes }).from(licenceCases).where(eq(licenceCases.studentId, studentId)).limit(1);
  return { learner, vehicles: vs, missing: missingDocs(learner.docs), notes: c?.notes ?? null, today: ymd(new Date()) };
}
