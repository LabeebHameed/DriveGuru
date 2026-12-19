import Link from "next/link";
import { AdminShell } from "@/components/shell/admin-shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { sendRemindersAction } from "@/features/admin/schedule/actions";
import { ActionForm } from "@/features/admin/schedule/action-form";
import { getDaySchedule } from "@/features/admin/schedule/queries";
import { Timeline } from "@/features/admin/schedule/timeline";
import { clock, minutes, openings } from "@/features/admin/schedule/openings";
import { FilterChips } from "@/features/admin/ui";
import { formatDate } from "@/lib/format";
import { requireRole } from "@/server/auth/session";
import { ymd } from "@/server/scheduling/rules";
import { parseYmd } from "@/server/scheduling/slot-grid";

export const metadata = { title: "Schedule" };

export default async function SchedulePage({ searchParams }: {
  searchParams: Promise<{ date?: string; view?: string; resource?: string; lesson?: string; learner?: string; student?: string }>
}) {
  await requireRole("admin");
  const q = await searchParams;
  const day = parseYmd(q.date ?? "") ?? new Date();
  const key = ymd(day);
  const view = q.view === "vehicles" ? "vehicles" : "instructors";
  const data = await getDaySchedule(day);
  const resource = data[view].find(r => r.id === q.resource);
  // ?learner=<enrollment id> (rows on the students list) or ?student=<student id> (licence editor).
  const learner = data.enrollments.find(e => q.learner ? e.id === q.learner : q.student && e.studentId === q.student);
  const enrollments = learner ? [learner] : data.enrollments;
  const forLearner = learner ? "&learner=" + learner.id : "";
  const href = (date: string, id = resource?.id) =>
    `/admin/schedule?view=${view}&date=${date}${id ? "&resource=" + id : ""}${forLearner}`;
  const shift = (offset: number) => {
    const d = new Date(day);
    d.setDate(d.getDate() + offset);
    return d;
  };
  const lessons = data.lessons.map(l => ({
    id: l.id, student: l.student, studentId: l.studentId, leadId: l.leadId,
    instructor: l.instructorName, vehicle: l.vehicleName, instructors: l.instructorId, vehicles: l.vehicleId,
    start: minutes(l.startsAt), time: clock(minutes(l.startsAt)), duration: l.durationMinutes,
    status: l.status, pickup: l.pickupAddress, kind: l.kind.replace("_", " "), price: l.priceInr,
    issues: data.issues.get(l.id) ?? [], late: l.lateCancel,
  }));
  const rows = data[view].filter(r => !resource || r.id === resource.id).map(r => {
    const flag = "onLeave" in r ? (r.onLeave ? "On leave" : "") : r.status === "available" ? "" : r.status.replace("_", " ");
    return {
      id: r.id, name: r.name, flag, shift: "shift" in r ? r.shift : null,
      hint: "regNumber" in r ? r.regNumber : r.shift ?? "Full day",
      reassign: Boolean(flag) && lessons.some(l => l[view] === r.id && l.status === "scheduled"),
    };
  });
  return (
    <AdminShell title="Schedule" actions={
      <div className="day-switch">
        <Link href={href(ymd(shift(-1)))}>Previous</Link>
        <Link href={href(ymd(new Date()))}>Today</Link>
        <Link href={href(ymd(shift(1)))}>Next</Link>
      </div>
    }>
      <div className="dispatch">
        <Timeline key={key + view + resource?.id + q.lesson + forLearner} date={key} label={formatDate(day)} view={view} resource={resource?.id}
          selected={q.lesson} rows={rows} lessons={lessons} slots={openings(day, { ...data, enrollments })}
          enrollments={enrollments} instructors={data.instructors} vehicles={data.vehicles} controls={<div key="controls" className="contents">
          <form className="day-switch" key={key}>
            <input type="hidden" name="view" value={view} />
            {learner && <input type="hidden" name="learner" value={learner.id} />}
            {resource && <input type="hidden" name="resource" value={resource.id} />}
            <input name="date" type="date" aria-label="Schedule date" defaultValue={key} required />
            <Button type="submit" size="sm" variant="secondary">Go to date</Button>
          </form>
          <FilterChips options={[{value:"instructors", label:"By instructor"},{value:"vehicles",label:"By vehicle"}]} active={view}
            hrefFor={v => `/admin/schedule?view=${v}&date=${key}${forLearner}`} />
          {learner && <Link className={buttonVariants({variant:"secondary",size:"sm"})} href={href(key).replace(forLearner, "")}>Booking for {learner.student} ×</Link>}
          {resource && <Link className={buttonVariants({variant:"secondary",size:"sm"})} href={href(key,"")}>{resource.name} ×</Link>}
        </div>} week={
        <nav key="week" className="admin-week" aria-label="Week">
          {["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map((label,i) => {
            const offset = i - ((day.getDay() + 6) % 7);
            const d = shift(offset);
            return <Link key={label} href={href(ymd(d))} aria-label={formatDate(d)} aria-current={!offset ? "date" : undefined}>
              <span>{label}</span><strong>{d.getDate()}</strong>
            </Link>;
          })}
        </nav>
        } />
        <ActionForm action={sendRemindersAction} label="Send tomorrow’s reminders" variant="secondary" />
      </div>
    </AdminShell>
  );
}
