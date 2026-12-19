import Link from "next/link";
import { redirect } from "next/navigation";
import { getStudentDashboard } from "@/features/student/queries";
import { lessonTime, schoolDay } from "@/features/student/report";
import { requireRole } from "@/server/auth/session";
import { cn } from "@/lib/utils";

import { Reschedule } from "../reschedule";
import { Performance } from "./performance";

export const metadata = { title: "My progress" };

const FILTERS = ["all", "done", "upcoming"] as const;
type Filter = (typeof FILTERS)[number];

const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" });
const dayOfMonth = new Intl.DateTimeFormat("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" });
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
  if (!data) return <p>No active course.</p>;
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

  const counts = {
    all: data.lessons.length,
    done: data.lessons.filter(row => row.status === "completed").length,
    upcoming: data.lessons.filter(row => row.status === "scheduled").length,
  };
  const minutes = data.lessons.filter(row => row.status === "completed").reduce((sum, row) => sum + row.durationMinutes, 0);
  const days = [...new Set(data.lessons.map(row => schoolDay(row.startsAt)).filter(day => day <= today))].sort().slice(-7);
  const rows = [...data.lessons].reverse().filter(row =>
    (filter === "all" || (filter === "done" ? row.status === "completed" : row.status === "scheduled")) &&
    (!selected || schoolDay(row.startsAt) === selected));
  const percent = total ? Math.min(100, Math.round(done / total * 100)) : 0;
  const circumference = 2 * Math.PI * 34;

  return <>
    <h1 className="sr-only">My progress</h1>
    <section aria-label="Course progress" className="flex items-center gap-4 rounded-3xl border bg-card p-4">
      <svg width="84" height="84" viewBox="0 0 84 84" role="img" aria-label={`${done} of ${total} lessons done`} className="shrink-0">
        <circle cx="42" cy="42" r="34" fill="none" strokeWidth="10" className="stroke-muted" />
        <circle cx="42" cy="42" r="34" fill="none" strokeWidth="10" strokeLinecap="round" className="stroke-primary"
          strokeDasharray={`${circumference * percent / 100} ${circumference}`} transform="rotate(-90 42 42)" />
        <text x="42" y="47" textAnchor="middle" fontSize="16" fontWeight="600" className="fill-foreground">{percent}%</text>
      </svg>
      <div className="grid min-w-0 flex-1 gap-2">
        <p className="text-[15px] font-semibold tracking-tight">{done} of {total} lessons done</p>
        <div className="flex flex-wrap gap-1.5">
          <span className="flex h-[22px] items-center rounded-full bg-accent-tint px-2.5 text-[11px] font-medium text-primary">{minutes} min driven</span>
          {left !== null && <span className="flex h-[22px] items-center rounded-full bg-muted px-2.5 text-[11px] font-medium text-ink-2">{left} left</span>}
        </div>
        <div><Performance completed={done} tone="solid" /></div>
      </div>
    </section>

    {days.length > 0 && <nav aria-label="Lesson days" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {days.map(day => {
        const active = day === selected;
        return <Link key={day} href={href(filter, active ? null : day)} aria-current={active ? "date" : undefined}
          className={cn("flex h-[58px] min-w-[54px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[18px] border",
            active ? "border-foreground bg-foreground text-background" : "bg-card")}>
          <span className={cn("text-[10px]", active ? "opacity-80" : "text-muted-foreground")}>{weekday.format(at(day))}</span>
          <span className={cn("text-sm tabular-nums", active ? "font-semibold" : "font-medium")}>{dayOfMonth.format(at(day))}</span>
        </Link>;
      })}
    </nav>}

    <nav aria-label="Filter lessons" className="mt-1 flex gap-1.5">
      {FILTERS.map(name => {
        const active = name === filter;
        return <Link key={name} href={href(name, selected)} aria-current={active ? "true" : undefined}
          className={cn("flex h-8 items-center gap-1.5 rounded-full border py-0 pr-1.5 pl-3 text-xs",
            active ? "border-foreground bg-foreground text-background" : "bg-card")}>
          <span className="capitalize">{name}</span>
          <span className={cn("flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] tabular-nums",
            active ? "bg-white/20" : "bg-muted")}>{counts[name]}</span>
        </Link>;
      })}
    </nav>

    <section aria-label="Lesson report" className="grid gap-2">
      {!rows.length && <p className="rounded-[20px] border bg-card px-4 py-3 text-sm text-muted-foreground">
        {data.lessons.length ? "No lessons match this view." : "No lessons booked yet."}
      </p>}
      <ol className="grid gap-2">
        {rows.map(row => {
          const [label, tone] = chip[row.status] ?? [row.status.replace("_", " "), "bg-muted text-ink-2"];
          const canReschedule = row.status === "scheduled" && row.startsAt > now &&
            data.ride?.lesson !== row.id && !(data.pickup && row.id === data.next?.id);
          const canReview = row.status === "completed";
          return <li key={row.id} className="grid gap-2 rounded-[20px] border bg-card px-3.5 py-3">
            <div className="flex items-center gap-3">
              <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-xs font-semibold text-foreground tabular-nums">
                {numbers.get(row.id) ?? "–"}
              </div>
              <div className="min-w-0 flex-1 text-[13px]">
                <p className="font-medium">{lessonTime(row.startsAt)} IST</p>
                <p className="text-[11px] text-muted-foreground">{row.durationMinutes} min · {row.instructor}</p>
              </div>
              <span className={cn("flex h-5 shrink-0 items-center rounded-full px-2 text-[10px] font-medium", tone)}>{label}</span>
            </div>
            {(canReschedule || canReview) && <div className="flex gap-2 pl-12">
              {canReschedule && <Reschedule lesson={row} />}
              {canReview && <Performance completed={done} lesson={{
                number: completedNumbers.get(row.id)!,
                time: lessonTime(row.startsAt),
                instructor: row.instructor,
                minutes: row.durationMinutes,
              }} />}
            </div>}
          </li>;
        })}
      </ol>
    </section>
  </>;
}
