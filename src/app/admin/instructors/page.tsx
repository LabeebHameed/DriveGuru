import { IconArrowUpRight as ArrowUpRight } from "@tabler/icons-react";
import Link from "next/link";
import { getDaySchedule } from "@/features/admin/schedule/queries";
import { clock, minutes, openings, position, spanPercent } from "@/features/admin/schedule/openings";
import { initials } from "@/features/admin/students/profile-ui";
import { SHIFT_HOURS } from "@/server/scheduling/rules";
import { buttonVariants } from "@/components/ui/button";
import { AdminShell } from "@/components/shell/admin-shell";
import { SHIFT_LABELS } from "@/features/admin/instructors/instructor-profile";
import { LeaveForm } from "@/features/admin/instructors/leave-form";
import { LeaveList } from "@/features/admin/instructors/leave-list";
import { listInstructors, upcomingLeave } from "@/features/admin/instructors/queries";
import { matchesSearch, pick } from "@/features/admin/list";
import { listPayouts } from "@/features/admin/payroll/queries";

import { Empty, FilterChips, recordPage, SearchForm, Section, StatCard, Toolbar } from "@/features/admin/ui";
import { Modal } from "@/features/admin/ui/modal";

import { formatInr } from "@/lib/format";
import { requireRole } from "@/server/auth/session";
import { ymd } from "@/server/scheduling/rules";

export const metadata = { title: "Instructors" };
export const dynamic = "force-dynamic";

export default async function InstructorsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("admin");
  const sp = await searchParams;
  const q = pick(sp.q);
  const view = (["active", "leave", "inactive", "all"] as const).find((v) => v === pick(sp.status)) ?? "active";
  const today = ymd(new Date());
  const [all, leave, schedule, payouts] = await Promise.all([listInstructors(), upcomingLeave(today), getDaySchedule(new Date()), listPayouts()]);

  const active = all.filter((r) => r.instructor.active);
  const onLeaveToday = leave.filter((l) => l.leave.fromDate <= today && l.leave.toDate >= today);
  const free = openings(new Date(),schedule);
  const hoursThisMonth = Math.round(all.reduce((s, r) => s + r.hoursThisMonth, 0) * 10) / 10;
  const awaiting = payouts.filter((p) => !p.paidAt);
  const awaitingInr = awaiting.reduce((s, p) => s + p.amountInr, 0);
  const back = encodeURIComponent(`/admin/instructors?status=${view}&q=${encodeURIComponent(q ?? "")}&page=${Number(pick(sp.page)) || 1}`);
  const onLeaveIds = new Set(onLeaveToday.map((l) => l.leave.instructorId));
  const inView = (r: (typeof all)[number]) =>
    view === "all" ? true : view === "inactive" ? !r.instructor.active : view === "leave" ? onLeaveIds.has(r.instructor.id) : r.instructor.active;
  const rows = all.filter((r) => inView(r) && matchesSearch(q, r.instructor.name, r.instructor.phone, r.instructor.email));
  const hrefFor = (v: string) => {
    const p = new URLSearchParams();
    if (v !== "active") p.set("status", v);
    if (q) p.set("q", q);
    const s = p.toString();
    return `/admin/instructors${s ? `?${s}` : ""}`;
  };

  const page = recordPage(rows.length, pick(sp.page), hrefFor(view));

  return (
    <AdminShell title="Instructors">
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard label="Instructors" value={active.length} hint={`active of ${all.length}`} />
          <StatCard label="On leave today" value={onLeaveToday.length} hint={onLeaveToday.length ? onLeaveToday.map((l) => l.instructorName).join(", ") : "Everyone is in"} />
          <StatCard
            label="Hours taught this month"
            value={hoursThisMonth}
            hint={awaiting.length ? `${formatInr(awaitingInr)} payroll awaiting payment` : "No payroll awaiting payment"}
          />
        </div>
        <Toolbar
          actions={
            <>
              <SearchForm q={q} placeholder="Search" keep={{ status: view === "active" ? undefined : view }} />
              <Link href="/admin/instructors/new" className={buttonVariants()}>
                Add instructor
              </Link>
            </>
          }
        >
          <FilterChips
            options={[
              { value: "active", label: "Active" },
              { value: "leave", label: `On leave today${onLeaveToday.length ? ` (${onLeaveToday.length})` : ""}` },
              { value: "inactive", label: "Inactive" },
              { value: "all", label: "All" },
            ]}
            active={view}
            hrefFor={hrefFor}
          />
        </Toolbar>

        {rows.length ? (
          <div className="instructor-grid">
            {rows.slice(page.start,page.end).map(({ instructor: i, lessonsThisWeek, hoursThisMonth }) => {
              const mine = schedule.lessons.filter(l => l.instructorId === i.id && ["scheduled","completed"].includes(l.status));
              const opening = free.find(s => s.instructors.includes(i.id));
              const [from,to] = SHIFT_HOURS[i.shift ?? "both"];
              const absent = onLeaveIds.has(i.id);
              return <article key={i.id}>
                <Link href={`/admin/instructors/${i.id}?back=${back}`}>
                  <span className="admin-initials">{initials(i.name)}</span>
                  <strong>{i.name}</strong><small>{SHIFT_LABELS[i.shift ?? "both"]}</small>
                  <ArrowUpRight size={17}/>
                </Link>
                <div className="shift-track" aria-label={`${mine.length} lessons today`}>
                  {i.active && !absent && <span style={{ left:position(from*60)+"%", right:100-position(to*60)+"%" }}/>}
                  {mine.map(l => <Link key={l.id} href={`/admin/schedule?date=${today}&lesson=${l.id}`}
                    title={clock(minutes(l.startsAt))+" · "+l.student}
                    style={{ left:position(minutes(l.startsAt))+"%", width:spanPercent(l.durationMinutes)+"%" }}/>)}
                </div>
                <div className="shift-axis"><span>6 am</span><span>1 pm</span><span>8 pm</span></div>
                <small>{mine.length} today · {lessonsThisWeek} this week · {hoursThisMonth} h this month</small>
                <footer>
                  <span className={absent ? "work-danger" : opening ? "work-success" : ""}>
                    {!i.active ? "Inactive" : absent ? "On leave today" : opening ? "Free at " + clock(opening.start) : "No more slots today"}
                  </span>
                  {i.active && <Link href={`/admin/schedule?view=instructors&resource=${i.id}&date=${today}`}>Schedule <ArrowUpRight size={14}/></Link>}
                </footer>
              </article>;
            })}
          </div>
        ) : (
          <Empty>{q ? "No instructors match your search." : view === "leave" ? "Nobody is on leave today." : "No instructors here."}</Empty>
        )}

        {page.controls}
        <Section
          title="Leave"
          actions={
            <Modal title="Mark leave" trigger="Mark leave">
              <LeaveForm instructors={active.map((r) => r.instructor)} />
            </Modal>
          }
        >
          <LeaveList rows={leave} />
        </Section>
      </div>
    </AdminShell>
  );
}
