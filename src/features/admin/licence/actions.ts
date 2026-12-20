"use server";

import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { courses, enrollments, licenceCases, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { ymd } from "@/server/scheduling/rules";
import { learnerLicenceDates } from "@/server/licence/dates";
import { notify } from "@/server/notify";
import { nextCourseOffer, validateTestDate } from "./stages";
import { getLicenceBoard } from "./queries";

async function requireAdmin() {
  const s = await getSession();
  if (!s || s.role !== "admin") redirect("/login");
  return s;
}

function back(studentId: string | null, params: Record<string, string | number>): never {
  revalidatePath("/admin/students");
  const path = studentId ? `/admin/students/${studentId}` : "/admin/students";
  if (studentId) revalidatePath(path);
  redirect(`${path}?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}${studentId ? "#licence" : ""}`);
}

const ymdStr = z.iso.date();
const uuid = z.string().uuid();
const raw = (f: FormData) => Object.fromEntries([...f.entries()].map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]));
const sid = (f: FormData) => String(f.get("studentId") ?? "");

async function getCase(studentId: string) {
  const db = await getDb();
  const [c] = await db.select().from(licenceCases).where(eq(licenceCases.studentId, studentId)).limit(1);
  if (c) return c;
  const [created] = await db.insert(licenceCases).values({ studentId }).returning();
  return created!;
}

/** Practice car of the learner's newest enrollment. */
async function practiceVehicle(studentId: string) {
  const db = await getDb();
  const rows = await db.select({ vehicleId: enrollments.vehicleId }).from(enrollments).where(eq(enrollments.studentId, studentId)).orderBy(enrollments.createdAt);
  return rows.reverse().find((r) => r.vehicleId)?.vehicleId ?? null;
}

const MANUAL_STAGES = ["docs_pending", "docs_collected", "ll_applied"] as const;

export async function setEarlyStage(formData: FormData) {
  await requireAdmin();
  const p = z.object({ studentId: uuid, stage: z.enum(MANUAL_STAGES) }).safeParse(raw(formData));
  if (!p.success) back(sid(formData) || null, { error: "Pick a valid stage." });
  const c = await getCase(p.data.studentId);
  // Only the paperwork stages are edited by hand; never drag a later stage back.
  if (!["docs_pending", "docs_collected", "ll_applied"].includes(c.stage)) back(p.data.studentId, { error: "The learner's licence is already issued; the stage moves on its own now." });
  const db = await getDb();
  await db.update(licenceCases).set({ stage: p.data.stage, updatedAt: new Date() }).where(eq(licenceCases.id, c.id));
  back(p.data.studentId, { saved: 1 });
}

export async function recordLearnersLicence(formData: FormData) {
  await requireAdmin();
  const p = z.object({ studentId: uuid, llNumber: z.string().min(2), llIssuedOn: ymdStr }).safeParse(raw(formData));
  if (!p.success) back(sid(formData) || null, { error: "Enter the LL number and issue date." });
  const { testEligibleFrom, llExpiresOn } = learnerLicenceDates(p.data.llIssuedOn);
  const c = await getCase(p.data.studentId);
  const db = await getDb();
  // Do not drag a later stage (test booked, passed…) back to "LL issued".
  const early = ["docs_pending", "docs_collected", "ll_applied", "ll_issued"].includes(c.stage);
  await db
    .update(licenceCases)
    .set({ llNumber: p.data.llNumber, llIssuedOn: p.data.llIssuedOn, testEligibleFrom, llExpiresOn, ...(early ? { stage: "ll_issued" as const } : {}), updatedAt: new Date() })
    .where(eq(licenceCases.id, c.id));
  back(p.data.studentId, { saved: 1 });
}

export async function bookTest(formData: FormData) {
  await requireAdmin();
  const p = z.object({ studentId: uuid, testDate: ymdStr, testVehicleId: z.preprocess((v) => (v === "" ? null : v), uuid.nullable()) }).safeParse(raw(formData));
  if (!p.success) back(sid(formData) || null, { error: "Pick a test date." });
  const c = await getCase(p.data.studentId);
  if (c.stage === "test_passed" || c.stage === "dl_issued") back(p.data.studentId, { error: "This learner has already passed the test." });
  const why = validateTestDate(p.data.testDate, c);
  if (why) back(p.data.studentId, { error: why });
  const vehicleId = p.data.testVehicleId ?? (await practiceVehicle(p.data.studentId));
  const db = await getDb();
  await db.update(licenceCases).set({ testDate: p.data.testDate, testVehicleId: vehicleId, stage: "test_booked", updatedAt: new Date() }).where(eq(licenceCases.id, c.id));
  back(p.data.studentId, { saved: 1 });
}

export async function recordTestResult(formData: FormData) {
  await requireAdmin();
  const p = z.object({ studentId: uuid, result: z.enum(["pass", "fail"]) }).safeParse(raw(formData));
  if (!p.success) back(sid(formData) || null, { error: "Pick pass or fail." });
  const c = await getCase(p.data.studentId);
  if (c.stage !== "test_booked") back(p.data.studentId, { error: "Book a test date before recording a result." });
  const db = await getDb();

  const firstTestOn = c.attempts === 0 ? c.testDate ?? ymd(new Date()) : c.firstTestOn;
  if (p.data.result === "pass") {
    const [course] = await db
      .select({ name: courses.name })
      .from(enrollments)
      .innerJoin(courses, eq(courses.id, enrollments.courseId))
      .where(eq(enrollments.studentId, p.data.studentId))
      .orderBy(desc(enrollments.createdAt))
      .limit(1);
    const offer = nextCourseOffer(course?.name);
    await db.update(licenceCases).set({ stage: "test_passed", firstTestOn, attempts: c.attempts + 1, updatedAt: new Date() }).where(eq(licenceCases.id, c.id));
    await notify(p.data.studentId, {
      kind: "review_request",
      title: "Congratulations on passing your driving test!",
      body: "We would love a quick review of your experience with DriveGuru.",
      href: "/student",
    });
    await notify(p.data.studentId, {
      kind: "course_offer",
      title: `Next up: ${offer}`,
      body: offer === "Refresher" ? "Keep your skills sharp with a refresher lesson whenever you need it." : `You have your licence on two wheels. Ready to learn on four? Ask us about the ${offer} course.`,
      href: "/student",
    });
  } else {
    await db.update(licenceCases).set({ stage: "test_failed", firstTestOn, attempts: c.attempts + 1, testDate: null, updatedAt: new Date() }).where(eq(licenceCases.id, c.id));
    await notify(p.data.studentId, {
      kind: "general",
      title: "Do not worry, you can retake the test",
      body: "We will line up extra lessons and a new test date for you. Our team will be in touch shortly.",
      href: "/student",
    });
  }
  back(p.data.studentId, { result: p.data.result });
}

export async function issueDl(formData: FormData) {
  await requireAdmin();
  const p = z.object({ studentId: uuid, dlNumber: z.string().min(2) }).safeParse(raw(formData));
  if (!p.success) back(sid(formData) || null, { error: "Enter the DL number." });
  const c = await getCase(p.data.studentId);
  if (c.stage !== "test_passed" && c.stage !== "dl_issued") back(p.data.studentId, { error: "Record a pass before issuing the driving licence." });
  const db = await getDb();
  await db.update(licenceCases).set({ dlNumber: p.data.dlNumber, stage: "dl_issued", updatedAt: new Date() }).where(eq(licenceCases.id, c.id));
  back(p.data.studentId, { saved: 1 });
}

/** LL expiring within 30 days -> student + admins; eligible learners -> student + admins. */
export async function sendExpiryAlerts(formData?: FormData) {
  await requireAdmin();
  // The button sits on both the dashboard and the students page; go back to whichever it was pressed on.
  const returnTo = formData?.get("returnTo") === "/admin" ? "/admin" : "/admin/students";
  const { alerts } = await getLicenceBoard();
  const db = await getDb();
  const admins = (await db.select({ id: users.id }).from(users).where(and(eq(users.role, "admin"), eq(users.active, true)))).map((a) => a.id);
  let sent = 0;
  for (const r of alerts.expiring) {
    const when = r.days < 0 ? `expired ${-r.days} day(s) ago` : r.days === 0 ? "expires today" : `expires in ${r.days} day(s)`;
    await notify(r.studentId, {
      kind: "licence_expiry", title: `Your learner’s licence ${when}`,
      body: `Contact the office about your test window. Expiry date ${r.llExpiresOn}.`, href: "/student/tests",
    });
    await notify(admins, {
      kind: "licence_expiry",
      title: `${r.name}: learner's licence ${when}`,
      body: `The learner's licence expiry date is ${r.llExpiresOn}. The RTO test has to be taken before it lapses.`,
      href: `/admin/students/${r.studentId}#licence`,
    });
    sent++;
  }
  for (const r of alerts.eligible) {
    await notify(r.studentId, {
      kind: "test_eligible",
      title: "You can now book your RTO driving test",
      body: `Your 30-day wait is over (eligible from ${r.testEligibleFrom}). We will help you pick a test date.`,
      href: "/student",
    });
    await notify(admins, {
      kind: "test_eligible",
      title: `${r.name} is eligible for the RTO test`,
      body: `Eligible from ${r.testEligibleFrom} and no test is booked yet.`,
      href: `/admin/students/${r.studentId}#licence`,
    });
    sent++;
  }
  revalidatePath(returnTo);
  redirect(`${returnTo}?alerted=${sent}`);
}
