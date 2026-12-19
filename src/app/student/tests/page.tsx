import { BookOpen, Flag } from "lucide-react";
import { getLicenceRecord } from "@/features/student/licence";
import { getStudentDashboard } from "@/features/student/queries";
import { schoolDay } from "@/features/student/report";
import { demoTests, testStatus } from "@/features/student/test-details";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "My tests" };

const calendar = new Intl.DateTimeFormat("en-IN", {
  weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata",
});

function date(value: string | null) {
  return value ? calendar.format(new Date(value)) : "Not recorded";
}

function Details({ rows }: { rows: [string, string][] }) {
  return <dl className="mt-4 divide-y text-sm">
    {rows.map(([label, value]) => (
      <div key={label} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-3">
        <dt className="text-muted-foreground">{label}</dt>
        <dd className="font-medium">{value}</dd>
      </div>
    ))}
  </dl>;
}

export default async function Tests() {
  const { sub } = await requireRole("student");
  const [course, saved] = await Promise.all([getStudentDashboard(sub), getLicenceRecord(sub)]);
  const demo = !saved && process.env.NODE_ENV === "development" && course && course.courseName !== "Refresher";
  const record = saved ?? (demo ? demoTests(schoolDay(course.createdAt),
    course.vehicleType === "car" ? "Maruti Swift · KA01CD5678" : "Activa 125 · KA01AB1234") : null);
  const status = record && testStatus(record, schoolDay(new Date()));
  const badge = "ml-auto rounded-full bg-accent-tint px-3 py-1 text-xs font-medium text-primary";

  return <>
    <div>
      {course && <p className="text-sm text-primary">{course.courseName}</p>}
      <h1 className="text-3xl font-semibold tracking-tight">My tests</h1>
    </div>
    {demo && <p className="rounded-xl bg-warn-tint p-3 text-sm text-warn">
      Demo schedule · These dates and results are examples. Confirm actual appointments with the school.
    </p>}
    {!record || !status ? <p className="rounded-2xl bg-card p-5">No test details recorded yet. Contact the school for your learner’s or final test schedule.</p> : <>
      <section className="rounded-2xl bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <BookOpen size={20} className="text-primary" />
          <h2 className="text-lg font-semibold">Learner’s test</h2>
          <span className={badge}>{status.learner}</span>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">Online theory test on road signs and traffic rules</p>
        <Details rows={[
          ["Test date", date(record.learnerDate)],
          ["Licence issued", date(record.issued)],
          ["Licence expires", date(record.expires)],
        ]} />
      </section>
      <section className="rounded-2xl bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Flag size={20} className="text-primary" />
          <h2 className="text-lg font-semibold">Final driving test</h2>
          <span className={badge}>{status.final}</span>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">Practical driving test at the RTO</p>
        <Details rows={[
          ["Eligible from", date(record.eligible)],
          [record.stage === "test_failed" ? "Last test date" : "Test date", date(record.finalDate)],
          ["Test vehicle", record.vehicle ?? "Not assigned"],
          ["Attempts", String(record.attempts)],
        ]} />
        <p className="mt-2 rounded-xl bg-accent-tint p-3 text-sm text-primary">{status.next}</p>
      </section>
    </>}
  </>;
}
