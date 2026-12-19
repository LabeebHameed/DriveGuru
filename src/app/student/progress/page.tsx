import Link from "next/link";
import { redirect } from "next/navigation";
import { getStudentDashboard } from "@/features/student/queries";
import { usageNote } from "@/features/student/lessons-left";
import { lessonTime, schoolDay } from "@/features/student/report";
import { requireRole } from "@/server/auth/session";
import { cn } from "@/lib/utils";

import { Reschedule } from "../reschedule";
import { DriverCard } from "@/features/ratings/card";

export const metadata = { title: "My progress" };

const FILTERS = ["all", "done", "upcoming"] as const;
type Filter = (typeof FILTERS)[number];

const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" });
const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const month = new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "Asia/Kolkata" });
const at = (day: string) => new Date(day + "T00:00:00+05:30");

const chip: Record<string, [string, string]> = {
  completed: ["Done", "bg-accent-tint text-primary"],
  scheduled: ["Scheduled", "bg-warn-tint text-warn"],
  no_show: ["Absent", "bg-bad-tint text-bad"],
  cancelled: ["Cancelled", "bg-bad-tint text-bad"],
};

function href(filter: Filter, date: string | null) {
  const query = new URLSearchParams();
  if (filter !== "all") query.set("filter", filter);
  if (date) query.set("date", date);
  const text = query.toString();
  return "/student/progress" + (text ? "?" + text : "");
}

export default async function Progress({ searchParams }: PageProps<"/student/progress">) {
  const session = await requireRole("student");
  const data = await getStudentDashboard(session.sub);
  if (!data) return <p className="panel p-5">No active course. Contact the school to check your enrolment.</p>;
  if (data.lessonCount === null) redirect("/student/home");
  const today = schoolDay(new Date());
  const first = schoolDay(data.createdAt);
  const { date, filter: asked } = await searchParams;
  const selected = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
    && date >= first && date <= today && !isNaN(Date.parse(date))
    && schoolDay(new Date(date)) === date ? date : null;
  const filter: Filter = FILTERS.find(name => name === asked) ?? "all";
  const { done, total, left } = data.progress;
  const now = new Date();

  // Lessons are numbered in the order they were booked to happen; cancelled ones take no number.
  const numbers = new Map<string, number>();
  data.lessons.filter(row => row.status !== "cancelled").forEach((row, index) => numbers.set(row.id, index + 1));
  const completedNumbers = new Map(data.lessons
    .filter(row => row.status === "completed")
    .map((row, index) => [row.id, index + 1]));

  const dated = data.lessons.filter(row => !selected || schoolDay(row.startsAt) === selected);
  const counts = {
    all: dated.length,
    done: dated.filter(row => row.status === "completed").length,
    upcoming: dated.filter(row => row.status === "scheduled").length,
  };
  const minutes = data.lessons.filter(row => row.status === "completed").reduce((sum, row) => sum + row.durationMinutes, 0);
  const days = [...new Set(data.lessons.map(row => schoolDay(row.startsAt)).filter(day => day <= today))].sort().slice(-7);
  const rows = dated.reverse().filter(row =>
    (filter === "all" || (filter === "done" ? row.status === "completed" : row.status === "scheduled")));
  const percent = total ? Math.min(100, Math.round(done / total * 100)) : 0;

  return <div className="grid items-start gap-4 md:grid-cols-[minmax(17rem,1fr)_minmax(0,1.9fr)]">
    <section aria-label="Course progress" className="panel grid gap-4 p-4">
      <h2 className="font-semibold">{data.courseName}</h2>
      <div>
        <div className="flex items-center justify-between gap-2 text-sm">
          <span>{done} of {total} lessons done</span><strong>{percent}%</strong>
        </div>
        <progress aria-label="Course completion" className="h-2 w-full" max={100} value={percent} />
        {usageNote(data.usage.lateCancelled, data.usage.noShows) && <p className="mt-2 text-[11px] text-muted-foreground">
          {usageNote(data.usage.lateCancelled, data.usage.noShows)} · cancel at least 3 hours ahead to keep a lesson
        </p>}
      </div>
      <dl className="flex gap-6 border-y py-4">
        <div><dt className="text-sm text-muted-foreground">Minutes driven</dt><dd className="text-xl font-semibold">{minutes}</dd></div>
        <div><dt className="text-sm text-muted-foreground">Lessons left</dt><dd className="text-xl font-semibold">{left}</dd></div>
      </dl>
      <div><DriverCard label="My stats" /></div>
    </section>
    <div className="grid min-w-0 gap-3">
    <div className="flex min-h-11 items-center justify-between gap-2">
      <h2 className="font-semibold">Lesson history</h2>
      {selected && <Link scroll={false} href={href(filter, null)} className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-primary">
        Clear {shortDate.format(at(selected))}
      </Link>}
    </div>
    {days.length > 0 && <nav aria-label="Lesson days" className="flex min-w-0 gap-0.5 min-[375px]:gap-1.5">
      {days.map(day => {
        const active = day === selected;
        return <Link key={day} scroll={false} href={href(filter, active ? null : day)} aria-current={active ? "date" : undefined}
          className={cn("flex min-h-[68px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg border",
            active ? "border-foreground bg-foreground text-background" : "bg-card")}>
          <span className={cn("text-[10px]", active ? "opacity-80" : "text-muted-foreground")}>{weekday.format(at(day))}</span>
          <span className="text-sm font-semibold tabular-nums">{Number(day.slice(-2))}</span>
          <span className={cn("text-xs", active ? "opacity-80" : "text-muted-foreground")}>{month.format(at(day))}</span>
        </Link>;
      })}
    </nav>}

    <nav aria-label="Filter lessons" className="flex flex-wrap gap-1.5">
      {FILTERS.map(name => {
        const active = name === filter;
        return <Link key={name} scroll={false} href={href(name, selected)} aria-current={active ? "true" : undefined}
          className={cn("flex h-11 items-center gap-1.5 rounded-lg border py-0 pr-1.5 pl-3 text-xs",
            active ? "border-foreground bg-foreground text-background" : "bg-card")}>
          <span className="capitalize">{name}</span>
          <span className={cn("flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] tabular-nums",
            active ? "bg-background/15" : "bg-muted")}>{counts[name]}</span>
        </Link>;
      })}
    </nav>

    <section aria-label="Lesson report" className="panel">
      {!rows.length && <p className="px-4 py-3 text-sm text-muted-foreground">
        {data.lessons.length ? "No lessons match this view." : "No lessons booked yet."}
      </p>}
      <ol className="divide-y">
        {rows.map(row => {
          const [label, tone] = chip[row.status] ?? [row.status.replace("_", " "), "bg-muted text-ink-2"];
          const canReschedule = row.status === "scheduled" && row.startsAt > now &&
            data.ride?.lesson !== row.id && !(data.pickup && row.id === data.next?.id);
          const canReview = row.status === "completed";
          return <li key={row.id} className="grid gap-2 px-3.5 py-3 xl:grid-cols-[1fr_auto] xl:items-center">
            <div className="flex items-center gap-3">
              <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-xs font-semibold text-foreground tabular-nums">
                {numbers.get(row.id) ?? "–"}
              </div>
              <div className="min-w-0 flex-1 text-[13px]">
                <p className="font-medium">{lessonTime(row.startsAt)} IST</p>
                <p className="text-[11px] text-muted-foreground">{row.durationMinutes} min · {row.instructor}</p>
              </div>
              <span className={cn("flex h-6 shrink-0 items-center rounded-full px-2 text-[10px] font-medium", tone)}>{label}</span>
            </div>
            {(canReschedule || canReview) && <div className="flex gap-2 pl-12 xl:pl-0">
              {canReschedule && <Reschedule lesson={row} />}
              {canReview && <DriverCard lessonId={row.id} label={`Lesson ${completedNumbers.get(row.id)} stats`} />}
            </div>}
          </li>;
        })}
      </ol>
    </section>
    </div>
  </div>;
}
