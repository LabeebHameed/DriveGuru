import { redirect } from "next/navigation";
import { Clock } from "lucide-react";
import { Practice } from "./practice";
import { getLicenceRecord } from "@/features/student/licence";
import { getActiveCourse } from "@/features/student/queries";
import { schoolDay } from "@/features/student/report";
import { testStatus } from "@/features/student/test-details";
import { isGuardian, requireRole } from "@/server/auth/session";
import { cn } from "@/lib/utils";

export const metadata = { title: "My tests" };

const calendar = new Intl.DateTimeFormat("en-IN", {
  weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata",
});

function date(value: string | null) {
  return value ? calendar.format(new Date(value)) : "Not recorded";
}

const good = new Set(["Passed", "Today", "Booked", "Eligible"]);
const bad = new Set(["Licence expired", "On hold", "Retest needed", "Check booking"]);
const tone = (label: string) => good.has(label) ? "bg-accent-tint text-primary" : bad.has(label) ? "bg-bad-tint text-bad" : "bg-warn-tint text-warn";

function TestCard({ title, status, rows }: { title: string; status: string; rows: [string, string][] }) {
  return <div className="grid gap-3 panel p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">{title}</h3>
      <span className={cn("flex h-6 w-fit items-center rounded-full px-2 text-[10px] font-medium", tone(status))}>{status}</span>
    </div>
    <dl className="grid gap-2">
      {rows.map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-x-2">
        <dt className="text-[13px] text-muted-foreground">{label}</dt>
        <dd className="text-[13px] font-medium">{value}</dd>
      </div>)}
    </dl>
  </div>;
}

export default async function Tests() {
  const session = await requireRole("student");
  const { sub } = session;
  const course = await getActiveCourse(sub);
  if (course?.lessonCount === null) redirect("/student/home");
  const record = await getLicenceRecord(sub);
  const status = record && testStatus(record, schoolDay(new Date()));

  return <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
    <div className="grid gap-3"><Practice guardian={isGuardian(session)} /></div>
    <div className="grid gap-3">
    <h2 className="font-semibold">Licence tests</h2>
    {!record || !status ? <p className="panel p-4 text-sm">No test details recorded yet. Contact the school for your learner’s or final test schedule.</p> : <>
      <section className="grid gap-3 sm:grid-cols-2 md:grid-cols-1">
        <TestCard title="Learner’s test" status={status.learner} rows={[
          ["Licence issued", date(record.issued)],
          ["Licence expires", date(record.expires)],
        ]} />
        <TestCard title="Final driving test" status={status.final} rows={[
          ["Eligible from", date(record.eligible)],
          [record.stage === "test_failed" ? "Last test date" : "Test date", date(record.finalDate)],
          ["Test vehicle", record.vehicle ?? "Not assigned"],
          ["Attempts", String(record.attempts)],
        ]} />
      </section>
      <section className="flex items-center gap-3 panel px-4 py-3.5">
        <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted"><Clock size={18} aria-hidden="true" /></div>
        <div className="min-w-0 flex-1">
          <p className="font-medium">Next step</p>
          <p className="text-[11px] text-muted-foreground">{status.next}</p>
        </div>
      </section>
    </>}
    </div>
  </div>;
}
