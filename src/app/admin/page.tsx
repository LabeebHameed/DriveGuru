import Link from "next/link";
import { ArrowRight, CalendarDays, ChevronRight, CircleAlert, Clock3, Plus, UserRoundPlus, Wallet, Wrench, IdCard, Bell } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { AdminShell } from "@/components/shell/admin-shell";
import { DashboardVehicleMap } from "@/components/dashboard-vehicle-map";
import { Summary, StatCard } from "@/features/admin/ui";
import { getDashboard } from "@/features/admin/queries";
import { toYmd } from "@/features/admin/reports/range";
import { formatDate, formatInr, formatTime } from "@/lib/format";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

const panel = "min-w-0 overflow-hidden rounded-xl border bg-card";
const heading = "flex min-h-13 flex-wrap items-center justify-between gap-2 px-4 py-2";
const action = "inline-flex min-h-9 items-center gap-1.5 text-[13px] font-medium text-primary hover:underline";
const lessonRow = "grid grid-cols-[5.5rem_1fr_auto] items-center gap-2 px-4 sm:grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,.85fr)_4.5rem] sm:px-5";


export default async function AdminPage() {
  await requireRole("admin");
  const now = new Date();
  const d = await getDashboard(now);
  const status = d.lessonsToday.byStatus;
  const stats = [
    { label: "Lessons today", value: d.lessonsToday.total, icon: CalendarDays, href: "/admin/schedule",
      hint: [`${status.completed ?? 0} done`, `${status.scheduled ?? 0} scheduled`, status.cancelled && `${status.cancelled} cancelled`, status.no_show && `${status.no_show} no-show`].filter(Boolean).join(" · ") },
    { label: "Collected today", value: formatInr(d.collectedTodayInr), icon: Wallet, href: "/admin/reports", hint: formatInr(d.collectedMonthInr) + " this month" },
    { label: "Outstanding", value: formatInr(d.outstandingInr), icon: Clock3, href: "/admin/students?status=dues", hint: "View student dues" },
    { label: "New enquiries", value: d.newEnquiries, icon: UserRoundPlus, href: "/admin/students?status=enquiries", hint: "View enquiries" },
  ];
  const urgent = d.alerts.filter(a => a.urgent).length;

  const alertRow = (a: (typeof d.alerts)[number], i: number) => {
    const Icon = a.urgent ? CircleAlert : a.kind === "vehicle" ? Wrench : a.kind === "licence" ? IdCard : Bell;
    const [name, ...detail] = a.text.split(": ");
    return <li key={i}>
      <Link href={a.href} className="flex items-center gap-2.5 px-4 py-3 hover:bg-muted/60">
        <span className={(a.urgent ? "admin-urgent" : "bg-muted text-muted-foreground") + " grid size-9 shrink-0 place-items-center rounded-full"}><Icon size={17}/></span>
        <span className="flex-1 text-sm font-medium wrap-anywhere">{a.urgent && <span className="sr-only">Urgent </span>}{name}
          {detail.length > 0 && <span className="mt-0.5 block text-[length:var(--admin-meta-size)] leading-relaxed font-normal text-muted-foreground first-letter:uppercase">{detail.join(": ")}</span>}
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground"/>
      </Link>
    </li>
  };

  return (
    <AdminShell
      title="Dashboard"
      subtitle={
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <time dateTime={toYmd(now)}>{now.toLocaleDateString("en-IN", { dateStyle: "full" })}</time>
          {urgent > 0 && <a className="admin-urgent-link font-medium underline underline-offset-2 lg:hidden" href="#attention">{urgent} urgent {urgent === 1 ? "alert" : "alerts"}</a>}
        </div>
      }
      actions={<Link href="/admin/students/new" className={buttonVariants({ size: "lg" })}><Plus data-icon="inline-start"/>Add student</Link>}
    >
      <div className="flex flex-col gap-3.5 tabular-nums">
        <Summary>
          {stats.map(stat => <StatCard key={stat.label} {...stat}/>)}
        </Summary>
        <div className="grid items-start gap-3.5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
          <section className={panel}>
            <div className={heading}>
              <h2 className="admin-section-title">Upcoming lessons</h2>
              <Link className={action} href="/admin/schedule">View schedule <ArrowRight size={15}/></Link>
            </div>
            {d.nextLessons.length === 0 ? <p className="p-5 text-sm text-muted-foreground">No upcoming lessons.</p> : <>
              <div className={lessonRow + " border-y bg-muted/60 py-2.5 text-[length:var(--admin-meta-size)] font-medium text-muted-foreground"}>
                <span>Time</span><span>Student</span><span className="hidden sm:block">Instructor</span><span className="text-right">Type</span>
              </div>
              <ol className="divide-y">
                {d.nextLessons.slice(0, 4).map(l => (
                  <li key={l.id}>
                    <Link href={`/admin/schedule?date=${toYmd(l.startsAt)}`} className={lessonRow + " min-h-12 py-2 text-sm hover:bg-muted/60"}>
                      <time dateTime={l.startsAt.toISOString()} className="font-medium">{formatTime(l.startsAt)}
                        <span className="block text-xs font-normal text-muted-foreground">{toYmd(now) === toYmd(l.startsAt) ? "Today" : formatDate(l.startsAt)}</span>
                      </time>
                      <span className="flex items-center gap-2.5 font-medium">
                        <span aria-hidden className="bg-muted text-muted-foreground hidden size-8 shrink-0 place-items-center rounded-full text-xs sm:grid">{l.who.split(" ").slice(0,2).map(n=>n[0]).join("")}</span>
                        <span className="wrap-anywhere">{l.who}<span className="block text-xs font-normal text-muted-foreground sm:hidden">with {l.instructor}</span></span>
                      </span>
                      <span className="hidden wrap-anywhere text-muted-foreground sm:block">{l.instructor}</span>
                      <span className={(l.kind === "trial" ? "bg-secondary text-secondary-foreground" : "bg-muted text-foreground") + " justify-self-end rounded-md px-2 py-1 text-xs font-medium capitalize"}>{l.kind.replaceAll("_"," ")}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            </>}
          </section>
          <section className={panel}>
            <div className={heading}>
              <h2 id="attention" className="admin-section-title scroll-mt-6">Needs attention</h2>
              {urgent > 0 && <span className="admin-urgent rounded-md px-2 py-1 text-xs font-medium">{urgent} urgent</span>}
            </div>
            <ul className="divide-y border-t">{d.alerts.slice(0, 3).map(alertRow)}</ul>
            {d.alerts.length > 3 && (
              <details className="border-t">
                <summary className="cursor-pointer px-5 py-3 text-sm font-medium text-primary hover:bg-muted">
                  {d.alerts.length - 3} more {d.alerts.length === 4 ? "alert" : "alerts"}
                </summary>
                <ul className="max-h-72 divide-y overflow-auto border-t">{d.alerts.slice(3).map(alertRow)}</ul>
              </details>
            )}
            {!d.alerts.length && <p className="p-5 text-sm text-muted-foreground">No alerts.</p>}
          </section>
        </div>
        <DashboardVehicleMap
          vehicles={d.fleet}
          lessons={d.nextLessons.map(l => ({
            vehicleId: l.vehicleId, time: formatDate(l.startsAt) + " · " + formatTime(l.startsAt),
            instructor: l.instructor, student: l.who, minutes: l.durationMinutes,
          }))}
        />
      </div>
    </AdminShell>
  );
}
