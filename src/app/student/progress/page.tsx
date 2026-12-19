import { redirect } from "next/navigation";
import { getStudentDashboard } from "@/features/student/queries";
import { dailyStats, lessonTime, schoolDay } from "@/features/student/report";
import { requireRole } from "@/server/auth/session";
import { Button } from "@/components/ui/button";

import { Reschedule } from "../reschedule";
import { Performance } from "./performance";

export const metadata = { title: "My progress" };

export default async function Progress({ searchParams }: PageProps<"/student/progress">) {
  const session = await requireRole("student");
  const data = await getStudentDashboard(session.sub);
  if (!data) return <p>No active course.</p>;
  if (data.lessonCount === null) redirect("/student/home");
  const today = schoolDay(new Date());
  const first = schoolDay(data.createdAt);
  const { date } = await searchParams;
  const selected = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
    && date >= first && date <= today && !isNaN(Date.parse(date))
    && schoolDay(new Date(date)) === date ? date : today;
  const stats = dailyStats(data.lessons, selected);
  const { done, total, left } = data.progress;

  const completedNumbers = new Map(data.lessons
    .filter(row => row.status === "completed")
    .map((row, index) => [row.id, index + 1]));

  return <>
    <div>
      <p className="text-sm text-primary">{data.courseName} · {data.minutes} min per lesson</p>
      <h1 className="text-3xl font-semibold tracking-tight">My progress</h1>
    </div>
    <section className="grid gap-3 rounded-2xl bg-card p-5 shadow-sm">
      <div className="flex flex-wrap items-center gap-x-2">
        <h2 className="font-medium">{done} completed</h2>
        <Performance completed={done} />
        {left !== null && <span className="ml-auto text-sm text-muted-foreground">{left} remaining</span>}
      </div>
      {total !== null && total > 0 && <progress className="w-full accent-primary" aria-label="Course progress" max={total} value={done} />}
      <form className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-sm">Daily stats
          <input type="date" name="date" required min={first} max={today} key={selected}
            defaultValue={selected} className="h-11 rounded-xl border px-3" />
        </label>
        <Button type="submit" className="h-11">View day</Button>
      </form>
      <p className="rounded-xl bg-accent-tint p-3 text-primary">
        {stats.count} completed · {stats.minutes} min of lesson time
      </p>
    </section>
    <section>
      <h2 className="mb-2 text-lg font-semibold">Lesson report</h2>
      <p className="mb-3 text-sm text-muted-foreground">
        {total === null ? "Pay per lesson" : `${total} lessons · ${total * data.minutes} min planned`} · Times in IST
      </p>
      {!data.lessons.length && <p>No lessons booked yet.</p>}
      <ol className="divide-y rounded-2xl bg-card px-4">
        {data.lessons.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-4 text-sm">
          <div>{lessonTime(row.startsAt)}
            <div className="text-muted-foreground">{row.durationMinutes} min · {row.instructor}</div>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span className="rounded-full bg-muted px-3 py-1 capitalize">{row.status.replace("_", " ")}</span>
            {row.status === "scheduled" && row.startsAt > new Date() &&
              data.ride?.lesson !== row.id && !(data.pickup && row.id === data.next?.id) && <Reschedule lesson={row} />}
            {row.status === "completed" && (
              <Performance completed={done} lesson={{
                number: completedNumbers.get(row.id)!,
                time: lessonTime(row.startsAt),
                instructor: row.instructor,
                minutes: row.durationMinutes,
              }} />
            )}
          </div>
        </li>)}
      </ol>
    </section>
  </>;
}
