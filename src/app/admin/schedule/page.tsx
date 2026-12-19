import { CalendarDays, CircleAlert, MapPin } from "lucide-react";
import Link from "next/link";
import { AlertTriangleIcon, CalendarPlusIcon, CarIcon, ChevronLeftIcon, ChevronRightIcon, MapPinIcon, UserIcon } from "lucide-react";
import { AdminShell } from "@/components/shell/admin-shell";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { reassignAction, sendRemindersAction } from "@/features/admin/schedule/actions";
import { ActionForm } from "@/features/admin/schedule/action-form";
import { BookForm } from "@/features/admin/schedule/book-form";
import { LessonActions } from "@/features/admin/schedule/lesson-actions";
import { getDaySchedule } from "@/features/admin/schedule/queries";
import { Timeline, type TimelineRow } from "@/features/admin/schedule/timeline";
import { Empty, Summary, Section, StatCard } from "@/features/admin/ui";
import { formatDate, formatInr, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requireRole } from "@/server/auth/session";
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
    const down = v.status !== "available";
    return {
      id: v.id,
      label: v.name,
      hint: `${v.regNumber} · ${v.type === "car" ? "car" : "two-wheeler"}`,
      disabled: down,
      flag: down ? v.status.replace("_", " ") : undefined,
      action:
        down && mine.some((l) => l.status === "scheduled") ? (
          <ActionForm action={reassignAction} fields={{ kind: "vehicle", id: v.id, date: key }} label="Move lessons" variant="destructive" size="xs" />
        ) : undefined,
      lessons: mine.map(asBlock),
    };
  });

  const nav = (href: string, label: React.ReactNode, active = false, ariaLabel?: string) => (
    <Link href={href} aria-label={ariaLabel} aria-current={active ? "page" : undefined} className={cn(buttonVariants({ variant: active ? "default" : "outline", size: "sm" }))}>
      {label}
    </Link>
  );

  return (
    <AdminShell
      title="Schedule"
      actions={
        <div className="flex items-center gap-1.5">
          {nav(shift(-1), <ChevronLeftIcon className="size-4" />, false, "Previous day")}
          {nav(`/admin/schedule?view=${view}`, "Today")}
          {nav(shift(1), <ChevronRightIcon className="size-4" />, false, "Next day")}
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-[28px]">{formatDate(day)}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl bg-muted/60 p-1">
              {nav(`/admin/schedule?date=${key}&view=instructors`, "By instructor", view === "instructors")}
              {nav(`/admin/schedule?date=${key}&view=vehicles`, "By vehicle", view === "vehicles")}
            </div>
            <ActionForm action={sendRemindersAction} label="Send reminders" variant="secondary" />
          </div>
        </div>

        <Summary columns={3}>
          <StatCard icon={CalendarDays} label="Lessons" value={data.counters.lessons} hint="Scheduled and completed" />
          <StatCard icon={CircleAlert} label="Needs attention" value={data.counters.attention} hint="Leave, broken vehicle or double-booking" className={data.counters.attention ? "text-red-800" : undefined} />
          <StatCard icon={MapPin} label="Pickups" value={data.counters.pickups} hint="Lessons with a pickup address" />
        </Summary>

        <details className="group rounded-2xl bg-card ring-1 ring-foreground/10">
          <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold text-primary hover:bg-muted/40">
            <span className="flex items-center gap-2">
              <CalendarPlusIcon className="size-4 text-primary" />
              Book a lesson
            </span>
            <span className="text-xs text-primary group-open:hidden">Expand</span>
            <span className="hidden text-xs text-primary group-open:inline">Collapse</span>
          </summary>
          <div className="border-t border-border/60 px-5 py-5">
            <BookForm
              date={key}
              enrollments={data.enrollments.map((e) => ({ id: e.id, label: `${e.student} · ${e.course}` }))}
              instructors={data.instructors.map((i) => ({ id: i.id, label: i.name }))}
              vehicles={data.vehicles.filter((v) => v.status === "available").map((v) => ({ id: v.id, label: `${v.name} (${v.regNumber})` }))}
            />
          </div>
        </details>

        <Section title="Timeline">
          <Timeline
            rows={view === "instructors" ? instructorRows : vehicleRows}
            empty={view === "instructors" ? "No active instructors." : "No vehicles."}
            isToday={key === ymd(new Date())}
          />
        </Section>



        <Section
          title="Lessons"
          actions={<span className="text-xs text-muted-foreground">{data.lessons.length} total</span>}
        >
          {data.lessons.length === 0 ? (
            <Empty>No lessons on this day.</Empty>
          ) : (
            <div className="flex flex-col gap-3">
              {data.lessons.map((l) => {
                const issues = data.issues.get(l.id);
                const cancelled = l.status === "cancelled";
                return (
                  <div
                    key={l.id}
                    className={cn(
                      "flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 transition-colors hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between",
                      cancelled && "opacity-65",
                      issues && "ring-destructive/40",
                    )}
                  >
                    <div className="flex min-w-0 items-start gap-4">
                      <div className="w-20 shrink-0">
                        <div className="text-sm font-semibold tabular-nums">{formatTime(l.startsAt)}</div>
                        <div className="text-xs text-muted-foreground">{l.durationMinutes} min</div>
                      </div>

                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{l.student}</span>
                          <Badge variant="outline">{kindLabel[l.kind] ?? l.kind}</Badge>
                          <Badge variant={statusVariant[l.status]} className="capitalize">{l.status.replace("_", " ")}</Badge>
                          {cancelled && l.lateCancel ? <Badge variant="outline">late</Badge> : null}
                          {l.priceInr ? <span className="text-xs font-medium text-muted-foreground tabular-nums">{formatInr(l.priceInr)}</span> : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <UserIcon className="size-3.5" />
                            {l.instructorName}
                          </span>
                          <span className="flex items-center gap-1">
                            <CarIcon className="size-3.5" />
                            {l.vehicleName ?? "No vehicle"}
                          </span>
                          {l.pickupAddress ? (
                            <span className="flex min-w-0 items-center gap-1 truncate" title={l.pickupAddress}>
                              <MapPinIcon className="size-3.5 shrink-0" />
                              <span className="truncate">{l.pickupAddress}</span>
                            </span>
                          ) : null}
                        </div>

                        {issues ? (
                          <div className="flex items-center gap-1.5 text-xs font-medium text-destructive">
                            <AlertTriangleIcon className="size-3.5 shrink-0" />
                            {issues.join(", ")}
                          </div>
                        ) : null}
                      </div>
                    </div>

                    {l.status === "scheduled" ? (
                      <div className="shrink-0 sm:pl-4">
                        <LessonActions lessonId={l.id} startsAtLocal={localInput(l.startsAt)} />
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </Section>
      </div>
    </AdminShell>
  );
}
