import { redirect } from "next/navigation";
import { Clock } from "lucide-react";
import { Practice } from "./practice";
import { getLicenceRecord } from "@/features/student/licence";
import { getActiveCourse } from "@/features/student/queries";
import { schoolDay } from "@/features/student/report";
import { testStatus } from "@/features/student/test-details";
import { requireRole } from "@/server/auth/session";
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
  return <div className="flex flex-col gap-1.5 rounded-[22px] border bg-card p-3.5">
    <span className={cn("flex h-5 w-fit items-center rounded-full px-2 text-[10px] font-medium", tone(status))}>{status}</span>
    <h3 className="mt-0.5 font-semibold">{title}</h3>
    <dl className="grid gap-1">
      {rows.map(([label, value]) => <div key={label}>
        <dt className="text-[10px] text-muted-foreground">{label}</dt>
        <dd className="text-[11px] font-medium">{value}</dd>
      </div>)}
    </dl>
  </div>;
}

export default async function Tests() {
  const { sub } = await requireRole("student");
  const course = await getActiveCourse(sub);
  if (course?.lessonCount === null) redirect("/student/home");
  const record = await getLicenceRecord(sub);
  const status = record && testStatus(record, schoolDay(new Date()));

  return <>
    <h1 className="sr-only">My tests</h1>
    <Practice />
    <h2 className="mt-3 px-1 text-sm font-semibold">Licence tests</h2>
    {!record || !status ? <p className="rounded-[22px] border bg-card p-4 text-sm">No test details recorded yet. Contact the school for your learner’s or final test schedule.</p> : <>
      <section className="grid grid-cols-2 gap-2">
        <TestCard title="Learner’s test" status={status.learner} rows={[
          ["Test date", date(record.learnerDate)],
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
      <section className="flex items-center gap-3 rounded-[22px] border bg-card px-4 py-3.5">
        <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted"><Clock size={18} aria-hidden="true" /></div>
        <div className="min-w-0 flex-1">
          <p className="font-medium">Next step</p>
          <p className="text-[11px] text-muted-foreground">{status.next}</p>
        </div>
      </section>
    </>}
  </>;
}
