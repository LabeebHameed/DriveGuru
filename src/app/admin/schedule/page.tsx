import Link from "next/link";
import { AdminShell } from "@/components/shell/admin-shell";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { reassignAction, sendRemindersAction } from "@/features/admin/schedule/actions";
import { ActionForm } from "@/features/admin/schedule/action-form";
import { BookForm } from "@/features/admin/schedule/book-form";
import { LessonActions } from "@/features/admin/schedule/lesson-actions";
import { getDaySchedule } from "@/features/admin/schedule/queries";
import { Timeline, type TimelineRow } from "@/features/admin/schedule/timeline";
import { Empty, Section, StatCard, Table } from "@/features/admin/ui";
import { formatDate, formatInr, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requireRole } from "@/server/auth/session";
import { notRunningReason } from "@/server/routing/running";
import { ymd } from "@/server/scheduling/rules";
import { parseYmd } from "@/server/scheduling/slot-grid";

export const metadata = { title: "Schedule" };
export const dynamic = "force-dynamic";

const kindLabel: Record<string, string> = { trial: "Trial", course: "Course", extra: "Extra", refresher: "Refresher", simulator: "Simulator", theory: "Theory", test_day: "Test day" };
const statusVariant = { scheduled: "default", completed: "secondary", cancelled: "outline", no_show: "destructive" } as const;
const pad = (n: number) => String(n).padStart(2, "0");
const localInput = (d: Date) => `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ date?: string; view?: string }> }) {
  await requireRole("admin");
  const q = await searchParams;
  const day = (q.date ? parseYmd(q.date) : null) ?? new Date(new Date().setHours(0, 0, 0, 0));
  const key = ymd(day);
  const view = q.view === "vehicles" ? "vehicles" : "instructors";
  const shift = (n: number) => {
    const d = new Date(day);
    d.setDate(d.getDate() + n);
    return `/admin/schedule?date=${ymd(d)}&view=${view}`;
  };

  const data = await getDaySchedule(day);
  const asBlock = (l: (typeof data.lessons)[number]) => ({
    id: l.id,
    startsAt: l.startsAt,
    durationMinutes: l.durationMinutes,
    status: l.status,
    student: l.student,
    kind: kindLabel[l.kind] ?? l.kind,
    pickupAddress: l.pickupAddress,
    problem: data.issues.has(l.id),
  });

  const instructorRows: TimelineRow[] = data.instructors.map((i) => {
    const mine = data.lessons.filter((l) => l.instructorId === i.id);
    const pending = mine.some((l) => l.status === "scheduled");
    return {
      id: i.id,
      label: i.name,
      hint: i.onLeave ? undefined : `${i.shift ?? "both"} shift`,
      disabled: i.onLeave,
      flag: i.onLeave ? `On leave${i.leaveReason ? `: ${i.leaveReason}` : ""}` : undefined,
      action:
        i.onLeave && pending ? (
          <ActionForm action={reassignAction} fields={{ kind: "instructor", id: i.id, date: key }} label="Reassign all" variant="destructive" size="xs" />
        ) : undefined,
      lessons: mine.map(asBlock),
    };
  });
  const vehicleRows: TimelineRow[] = data.vehicles.map((v) => {
    const mine = data.lessons.filter((l) => l.vehicleId === v.id);
    const reason = notRunningReason(v, key);
    const down = reason !== null;
    return {
      id: v.id,
      label: v.name,
      hint: `${v.regNumber} · ${v.type === "car" ? "car" : "two-wheeler"}`,
      disabled: down,
      flag: down ? reason : undefined,
      action:
        down && mine.some((l) => l.status === "scheduled") ? (
          <ActionForm action={reassignAction} fields={{ kind: "vehicle", id: v.id, date: key }} label="Move lessons" variant="destructive" size="xs" />
        ) : undefined,
      lessons: mine.map(asBlock),
    };
  });

  const nav = (href: string, label: string, active = false) => (
    <Link href={href} className={cn(buttonVariants({ variant: active ? "default" : "outline", size: "sm" }))}>
      {label}
    </Link>
  );

  return (
    <AdminShell
      title="Schedule"
      actions={
        <>
          {nav(shift(-1), "Previous")}
          {nav(`/admin/schedule?view=${view}`, "Today")}
          {nav(shift(1), "Next")}
        </>
      }
    >
      <div className="flex flex-col gap-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-medium">{formatDate(day)}</h2>
          <ActionForm action={sendRemindersAction} label="Send tomorrow's reminders" variant="secondary" />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard label="Lessons" value={data.counters.lessons} hint="Scheduled and completed" />
          <StatCard label="Needs attention" value={data.counters.attention} hint="Leave, broken vehicle or double-booking" className={data.counters.attention ? "ring-destructive/40" : undefined} />
          <StatCard label="Pickups" value={data.counters.pickups} hint="Lessons with a pickup address" />
        </div>

        <Section
          title="The 7 AM rush"
          actions={
            <div className="flex gap-1">
              {nav(`/admin/schedule?date=${key}&view=instructors`, "By instructor", view === "instructors")}
              {nav(`/admin/schedule?date=${key}&view=vehicles`, "By vehicle", view === "vehicles")}
            </div>
          }
        >
          <Timeline rows={view === "instructors" ? instructorRows : vehicleRows} empty={view === "instructors" ? "No active instructors." : "No vehicles."} />
        </Section>

        <Section title="Book a lesson">
          <BookForm
            date={key}
            enrollments={data.enrollments.map((e) => ({ id: e.id, label: `${e.student} · ${e.course}` }))}
            instructors={data.instructors.map((i) => ({ id: i.id, label: i.name }))}
            vehicles={data.vehicles.filter((v) => notRunningReason(v, key) === null).map((v) => ({ id: v.id, label: `${v.name} (${v.regNumber})` }))}
          />
        </Section>

        <Section title="Lessons">
          {data.lessons.length === 0 ? (
            <Empty>No lessons on this day.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Learner</th>
                  <th>Instructor</th>
                  <th>Vehicle</th>
                  <th>Pickup</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.lessons.map((l) => {
                  const issues = data.issues.get(l.id);
                  return (
                    <tr key={l.id} className={l.status === "cancelled" ? "text-muted-foreground" : undefined}>
                      <td className="whitespace-nowrap">
                        {formatTime(l.startsAt)}
                        <div className="text-xs text-muted-foreground">{l.durationMinutes} min</div>
                      </td>
                      <td>
                        {l.student}
                        <div className="text-xs text-muted-foreground">
                          {kindLabel[l.kind] ?? l.kind}
                          {l.priceInr ? ` · ${formatInr(l.priceInr)}` : ""}
                        </div>
                      </td>
                      <td>{l.instructorName}</td>
                      <td>{l.vehicleName ?? "—"}</td>
                      <td className="max-w-56 truncate" title={l.pickupAddress ?? undefined}>
                        {l.pickupAddress ?? "—"}
                      </td>
                      <td>
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge variant={statusVariant[l.status]}>{l.status.replace("_", " ")}</Badge>
                          {l.status === "cancelled" && l.lateCancel ? <Badge variant="outline">late</Badge> : null}
                        </div>
                        {issues ? <div className="mt-1 text-xs text-destructive">{issues.join(", ")}</div> : null}
                      </td>
                      <td>{l.status === "scheduled" ? <LessonActions lessonId={l.id} startsAtLocal={localInput(l.startsAt)} /> : null}</td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Section>
      </div>
    </AdminShell>
  );
}
