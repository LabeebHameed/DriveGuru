import { Users, CalendarOff, Clock3, Plus } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { AdminShell } from "@/components/shell/admin-shell";
import { SHIFT_LABELS } from "@/features/admin/instructors/instructor-profile";
import { LeaveForm } from "@/features/admin/instructors/leave-form";
import { LeaveList } from "@/features/admin/instructors/leave-list";
import { listInstructors, upcomingLeave } from "@/features/admin/instructors/queries";
import { matchesSearch, pick } from "@/features/admin/list";
import { listPayouts } from "@/features/admin/payroll/queries";
import { Empty, Summary, FilterChips, ROW, RowLink, SearchForm, Section, StatCard, Table, Toolbar } from "@/features/admin/ui";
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
  const [all, leave, payouts] = await Promise.all([listInstructors(), upcomingLeave(today), listPayouts()]);

  const active = all.filter((r) => r.instructor.active);
  const onLeaveToday = leave.filter((l) => l.leave.fromDate <= today && l.leave.toDate >= today);
  const hoursThisMonth = Math.round(all.reduce((s, r) => s + r.hoursThisMonth, 0) * 10) / 10;
  const awaiting = payouts.filter((p) => !p.paidAt);
  const awaitingInr = awaiting.reduce((s, p) => s + p.amountInr, 0);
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

  return (
    <AdminShell title="Instructors" actions={
        <Link href="/admin/instructors/new" className={buttonVariants()}>
          <Plus/> Add instructor
        </Link>
      }>
      <div className="flex flex-col gap-3.5">
        <Summary columns={3}>
          <StatCard icon={Users} label="Active instructors" value={active.length} hint={`${all.length} instructors in total`} />
          <StatCard icon={CalendarOff} label="On leave today" value={onLeaveToday.length} hint={onLeaveToday.length ? onLeaveToday.map((l) => l.instructorName).join(", ") : "Everyone is in"} />
          <StatCard icon={Clock3} label="Hours taught this month" value={hoursThisMonth} hint={awaiting.length ? `${formatInr(awaitingInr)} payroll awaiting payment` : "No payroll awaiting payment"} />
        </Summary>

        <Toolbar actions={<SearchForm q={q} placeholder="Search instructors" keep={{ status: view === "active" ? undefined : view }} />}>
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
          <Table className="directory">
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>Gender</th>
                <th>Shift</th>
                <th className="text-right">Hourly rate</th>
                <th className="text-right">Lessons this week</th>
                <th className="text-right">Hours this month</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ instructor: i, lessonsThisWeek, hoursThisMonth: hours }) => (
                <tr key={i.id} className={ROW}>
                  <td data-label="Name">
                    <RowLink href={`/admin/instructors/${i.id}`}>{i.name}</RowLink>
                  </td>
                  <td data-label="Phone">{i.phone ?? "—"}</td>
                  <td data-label="Gender" className="capitalize">{i.gender ?? "—"}</td>
                  <td data-label="Shift">{i.shift ? SHIFT_LABELS[i.shift] : "—"}</td>
                  <td data-label="Hourly rate" className="text-right tabular-nums">{i.hourlyRateInr != null ? formatInr(i.hourlyRateInr) : "—"}</td>
                  <td data-label="Lessons this week" className="text-right tabular-nums">{lessonsThisWeek}</td>
                  <td data-label="Hours this month" className="text-right tabular-nums">{hours}</td>
                  <td data-label="Status">{i.active ? <Badge variant="secondary">Active</Badge> : <Badge variant="outline">Inactive</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <Empty>{q ? "No instructors match your search." : view === "leave" ? "Nobody is on leave today." : "No instructors here."}</Empty>
        )}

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
