import Link from "next/link";
import { ArrowRight, CalendarDays, ChartColumn, ChevronRight, CircleAlert, Clock3, Plus, UserRoundPlus, Wallet, Wrench, IdCard, Bell } from "lucide-react";
import { AdminShell } from "@/components/shell/admin-shell";
import { DashboardVehicleMap } from "@/components/dashboard-vehicle-map";
import { getDb } from "@/db/client";
import { vehicles } from "@/db/schema";
import { Summary, StatCard } from "@/features/admin/ui";
import { getDashboard } from "@/features/admin/queries";
import { toYmd } from "@/features/admin/reports/range";
import { formatDate, formatInr, formatTime, formatYmd } from "@/lib/format";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

const panel = "min-w-0 overflow-hidden rounded-2xl border bg-card";
const heading = "flex min-h-16 flex-wrap items-center justify-between gap-2 px-5 py-3";
const action = "inline-flex min-h-9 items-center gap-1.5 text-[13px] font-medium text-primary hover:underline";
const lessonRow = "grid grid-cols-[5.5rem_1fr_auto] items-center gap-2 px-4 sm:grid-cols-[6rem_1.2fr_1fr_5rem] sm:px-5";
const tones = ["bg-teal-100 text-teal-800", "bg-indigo-100 text-indigo-800", "bg-orange-100 text-orange-900", "bg-sky-100 text-sky-800"];

export default async function AdminPage() {
  await requireRole("admin");
  const db = await getDb();
  const now = new Date();
  const [d, fleet] = await Promise.all([getDashboard(now), db.select().from(vehicles)]);
  const status = d.lessonsToday.byStatus;
  const stats = [
    { label: "Lessons today", value: d.lessonsToday.total, icon: CalendarDays, href: "/admin/schedule",
      hint: [`${status.completed ?? 0} done`, `${status.scheduled ?? 0} scheduled`, status.cancelled && `${status.cancelled} cancelled`, status.no_show && `${status.no_show} no-show`].filter(Boolean).join(" · ") },
    { label: "Collected today", value: formatInr(d.collectedTodayInr), icon: Wallet, href: "/admin/reports", hint: formatInr(d.collectedMonthInr) + " this month" },
    { label: "Outstanding", value: formatInr(d.outstandingInr), icon: Clock3, href: "/admin/students?status=dues", hint: "View student dues" },
    { label: "New enquiries", value: d.newEnquiries, icon: UserRoundPlus, href: "/admin/students?status=enquiries", hint: `${d.followUps.length} follow-up${d.followUps.length === 1 ? "" : "s"} due` },
  ];
  const urgent = d.alerts.filter(a => a.urgent).length;

  return (
    <AdminShell title="Dashboard" actions={
      <>
        <Link href="/admin/reports" className="hidden h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium hover:bg-muted sm:flex"><ChartColumn size={16}/>Reports</Link>
        <Link href="/admin/students/new" className="flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"><Plus size={17}/>Add student</Link>
      </>
    }>
      <div className="space-y-5 tabular-nums [&_h2]:text-[17px] [&_h2]:font-semibold [&_h2]:tracking-tight">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-2xl font-semibold tracking-tight sm:text-[28px]">Today at a glance</p>
          <time className="flex items-center gap-2 text-sm text-muted-foreground" dateTime={toYmd(now)}>
            <CalendarDays size={16}/>{now.toLocaleDateString("en-IN", { dateStyle: "full" })}
          </time>
        </div>
        <Summary>
          {stats.map(stat => <StatCard key={stat.label} {...stat}/>)}
        </Summary>
        <div className="grid items-start gap-5 xl:grid-cols-[1.75fr_1fr]">
          <section className={panel}>
            <div className={heading}>
              <h2>Upcoming lessons</h2>
              <Link className={action} href="/admin/schedule">View schedule <ArrowRight size={15}/></Link>
            </div>
            {d.nextLessons.length === 0 ? <p className="p-5 text-sm text-muted-foreground">No upcoming lessons.</p> : <>
              <div className={lessonRow + " border-y bg-muted/60 py-2.5 text-xs font-medium text-muted-foreground"}>
                <span>Time</span><span>Student</span><span className="hidden sm:block">Instructor</span><span className="text-right">Type</span>
              </div>
              <ol className="divide-y">
                {d.nextLessons.map((l,i) => (
                  <li key={l.id}>
                    <Link href={`/admin/schedule?date=${toYmd(l.startsAt)}`} className={lessonRow + " min-h-[68px] py-3 text-sm hover:bg-muted/60"}>
                      <time dateTime={l.startsAt.toISOString()} className="font-medium">{formatTime(l.startsAt)}
                        <span className="block text-xs font-normal text-muted-foreground">{toYmd(now) === toYmd(l.startsAt) ? "Today" : formatDate(l.startsAt)}</span>
                      </time>
                      <span className="flex items-center gap-2.5 font-medium">
                        <span aria-hidden className={tones[i%tones.length] + " hidden size-8 shrink-0 place-items-center rounded-full text-xs sm:grid"}>{l.who.split(" ").slice(0,2).map(n=>n[0]).join("")}</span>
                        <span className="wrap-anywhere">{l.who}<span className="block text-xs font-normal text-muted-foreground sm:hidden">with {l.instructor}</span></span>
                      </span>
                      <span className="hidden wrap-anywhere text-muted-foreground sm:block">{l.instructor}</span>
                      <span className={(l.kind === "trial" ? tones[1] : tones[0]) + " justify-self-end rounded-md px-2 py-1 text-xs font-medium capitalize"}>{l.kind.replaceAll("_"," ")}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            </>}
          </section>
          <section className={panel}>
            <div className={heading}>
              <h2>Needs attention</h2>
              {urgent > 0 && <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-800">{urgent} urgent</span>}
            </div>
            <ul className="max-h-[448px] divide-y overflow-auto border-t">
              {d.alerts.map((a,i) => {
                const Icon = a.urgent ? CircleAlert : a.kind === "vehicle" ? Wrench : a.kind === "licence" ? IdCard : Bell;
                const [name, ...detail] = a.text.split(": ");
                return <li key={i}>
                  <Link href={a.href} className="flex items-center gap-3 px-5 py-4 hover:bg-muted/60">
                    <span className={(a.urgent ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800") + " grid size-9 shrink-0 place-items-center rounded-full"}><Icon size={17}/></span>
                    <span className="flex-1 text-sm font-medium wrap-anywhere">{a.urgent && <span className="sr-only">Urgent </span>}{name}
                      <span className="mt-0.5 block text-[13px] font-normal text-muted-foreground first-letter:uppercase">{detail.join(": ")}</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground"/>
                  </Link>
                </li>
              })}
            </ul>
            {!d.alerts.length && <p className="p-5 text-sm text-muted-foreground">No alerts.</p>}
          </section>
        </div>
        <div className="grid items-start gap-5 xl:grid-cols-[1.75fr_1fr]">
          <DashboardVehicleMap
            vehicles={fleet.map(({id,name,regNumber,status}) => ({id,name,regNumber,status}))}
            lessons={d.nextLessons.map(l => ({
              id: l.id, vehicleId: l.vehicleId, time: formatDate(l.startsAt) + " · " + formatTime(l.startsAt),
              instructor: l.instructor, student: l.who, minutes: l.durationMinutes,
            }))}
          />
          <section className={panel}>
            <div className={heading}>
              <h2>Follow-ups due</h2>
              <Link className={action} href="/admin/students?status=enquiries">Enquiries <ArrowRight size={15}/></Link>
            </div>
            <ul className="max-h-96 divide-y overflow-auto border-t">
              {d.followUps.map(f => (
                <li key={f.id}>
                  <Link href={`/admin/students/enquiries/${f.id}`} className="flex items-center justify-between gap-2 px-5 py-4 text-sm font-medium hover:bg-muted">
                    {f.name}<span className="shrink-0 text-xs font-normal text-muted-foreground">{formatYmd(f.followUpOn)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {!d.followUps.length && <p className="p-5 text-sm text-muted-foreground">No follow-ups due.</p>}
          </section>
        </div>
      </div>
    </AdminShell>
  );
}
