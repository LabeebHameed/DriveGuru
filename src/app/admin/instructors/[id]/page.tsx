import Link from "next/link";
import { notFound } from "next/navigation";
import { IconPlus as PlusIcon, IconX as XIcon } from "@tabler/icons-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AdminShell } from "@/components/shell/admin-shell";
import { first, Notice } from "@/features/admin/fleet/ui";
import { deleteLeave } from "@/features/admin/instructors/actions";
import { InstructorProfile } from "@/features/admin/instructors/instructor-profile";
import { LeaveForm } from "@/features/admin/instructors/leave-form";
import { getInstructor, getInstructorLessons, getInstructorPhoto, listInstructors, upcomingLeave } from "@/features/admin/instructors/queries";
import { createPayoutAction, markPaidAction } from "@/features/admin/payroll/actions";
import { formatHours, isYmd, monthPeriod } from "@/features/admin/payroll/calc";
import { getPayrollRows, listPayouts } from "@/features/admin/payroll/queries";
import { Empty, Table } from "@/features/admin/ui";
import { Modal } from "@/features/admin/ui/modal";
import { formatDate, formatDateTime, formatInr, formatYmd } from "@/lib/format";
import { requireRole } from "@/server/auth/session";
import { ymd } from "@/server/scheduling/rules";

export const metadata = { title: "Instructor" };
export const dynamic = "force-dynamic";

const LESSON_ROWS = 6;

export default async function InstructorPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("admin");
  const { id } = await params;
  const sp = await searchParams;
  const instructor = await getInstructor(id);
  if (!instructor) notFound();

  // Pay period: the current month unless ?from=&to= say otherwise.
  const def = monthPeriod();
  const fromQ = first(sp.from);
  const toQ = first(sp.to);
  const from = isYmd(fromQ) ? fromQ : def.from;
  const to = isYmd(toQ) && toQ >= from ? toQ : monthPeriod(new Date(`${from}T00:00:00`)).to;
  const customPeriod = from !== def.from || to !== def.to;

  const [leave, lessons, payRows, payouts, photo, all] = await Promise.all([
    upcomingLeave(ymd(new Date()), id),
    getInstructorLessons(id),
    getPayrollRows(from, to),
    listPayouts(id),
    getInstructorPhoto(id),
    listInstructors(),
  ]);
  const pay = payRows.find((r) => r.id === id);
  const stats = all.find((r) => r.instructor.id === id);
  const ordered = [...lessons.upcoming, ...lessons.recent];
  const unpaid = payouts.filter((p) => !p.paidAt);

  return (
    <AdminShell title="Instructor" actions={instructor.active && <Link className="work-chip" href={`/admin/schedule?view=instructors&resource=${id}`}>Open schedule</Link>}>
      <div className="flex flex-col gap-6">
        <Notice error={first(sp.error)}>{first(sp.ok)}</Notice>

        <section className="flex flex-col gap-4 rounded-2xl p-5 ring-1 ring-foreground/10">
          <InstructorProfile
            instructor={{
              id: instructor.id,
              name: instructor.name,
              phone: instructor.phone,
              email: instructor.email,
              gender: instructor.gender,
              dateOfBirth: instructor.dateOfBirth,
              address: instructor.address,
              shift: instructor.shift,
              hourlyRateInr: instructor.hourlyRateInr,
              guardianName: instructor.guardianName,
              guardianPhone: instructor.guardianPhone,
              active: instructor.active,
            }}
            photoUrl={photo ? `/admin/instructors/${id}/photo/${photo.id}` : null}
            joined={formatDate(instructor.createdAt)}
          />

          <h2>Availability & payroll</h2>
          <div className="flex flex-col divide-y border-t text-sm [&>div]:py-2">
            {/* Workload */}
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">Workload</span>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
                <span>
                  <span className="font-medium tabular-nums">{stats?.lessonsThisWeek ?? 0}</span> <span className="text-muted-foreground">lessons this week</span>
                </span>
                <span>
                  <span className="font-medium tabular-nums">{stats?.hoursThisMonth ?? 0}</span> <span className="text-muted-foreground">hours this month</span>
                </span>
                <span>
                  <span className="font-medium tabular-nums">{lessons.upcoming.length}</span> <span className="text-muted-foreground">upcoming</span>
                </span>
              </div>
            </div>

            {/* Leave */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">Leave</span>
                <Modal title="Mark leave" trigger={<PlusIcon />} triggerSize="icon-xs" triggerLabel="Mark leave">
                  <LeaveForm instructorId={instructor.id} />
                </Modal>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {leave.length ? (
                  leave.map(({ leave: l, affectedLessons, conflictHref }) => (
                    <span key={l.id} className="flex items-center gap-1 rounded-full bg-muted py-0.5 pr-1 pl-2.5 text-xs">
                      {formatYmd(l.fromDate)}
                      {l.toDate !== l.fromDate ? ` – ${formatYmd(l.toDate)}` : ""}
                      {l.reason ? <span className="text-muted-foreground">· {l.reason}</span> : null}
                      {conflictHref ? (
                        <Link href={conflictHref} className="text-destructive underline underline-offset-2">
                          · {affectedLessons} to reassign
                        </Link>
                      ) : null}
                      <form action={deleteLeave}>
                        <input type="hidden" name="leaveId" value={l.id} />
                        <button type="submit" className="flex size-4 items-center justify-center rounded-full hover:bg-foreground/10" aria-label="Remove leave" title="Remove leave">
                          <XIcon className="size-3" />
                        </button>
                      </form>
                    </span>
                  ))
                ) : (
                  <span className="text-muted-foreground">No upcoming leave</span>
                )}
              </div>
            </div>

            {/* Pay */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-muted-foreground">
                  Pay · {customPeriod ? `${formatYmd(from)} to ${formatYmd(to)}` : "this month"}
                </span>
                {pay ? (
                  <div className="flex flex-wrap items-center gap-x-3">
                    <span className="font-semibold tabular-nums">{formatInr(pay.amountInr)}</span>
                    <span className="text-muted-foreground">
                      {formatHours(pay.minutes)} hrs × {formatInr(pay.rate)}/hr{pay.missingRate ? " (no rate set)" : ""}
                    </span>
                    {unpaid.length ? <span className="font-medium text-destructive">{formatInr(unpaid.reduce((s, p) => s + p.amountInr, 0))} awaiting payment</span> : null}
                  </div>
                ) : (
                  <span className="text-muted-foreground">Pay is only calculated for active instructors.</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Modal title={`Payouts · ${instructor.name}`} trigger="View payouts" triggerVariant="outline" triggerSize="sm" className="max-w-3xl">
                  <div className="flex flex-col gap-4">
                    <form method="get" className="flex flex-wrap items-end gap-3">
                      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                        From
                        <input type="date" name="from" defaultValue={from} className="h-8 rounded-lg border border-input bg-input/30 px-2 text-sm text-foreground" />
                      </label>
                      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                        To
                        <input type="date" name="to" defaultValue={to} className="h-8 rounded-lg border border-input bg-input/30 px-2 text-sm text-foreground" />
                      </label>
                      <Button type="submit" size="sm" variant="outline">
                        Show period
                      </Button>
                    </form>
                    <p className="text-xs text-muted-foreground">Completed lessons plus no-shows (the instructor turned up). Cancelled lessons are not paid.</p>
                    {payouts.length === 0 ? (
                      <Empty>No payouts yet.</Empty>
                    ) : (
                      <Table>
                        <thead>
                          <tr>
                            <th>Period</th>
                            <th className="text-right">Hours</th>
                            <th className="text-right">Rate</th>
                            <th className="text-right">Amount</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {payouts.map((p) => (
                            <tr key={p.id}>
                              <td>
                                {formatYmd(p.periodStart)} to {formatYmd(p.periodEnd)}
                              </td>
                              <td className="text-right tabular-nums">{formatHours(p.minutesTaught)}</td>
                              <td className="text-right tabular-nums">{formatInr(p.hourlyRateInr)}</td>
                              <td className="text-right tabular-nums">{formatInr(p.amountInr)}</td>
                              <td>
                                {p.paidAt ? (
                                  <Badge>paid {formatDate(p.paidAt)}</Badge>
                                ) : (
                                  <form action={markPaidAction}>
                                    <input type="hidden" name="id" value={p.id} />
                                    <input type="hidden" name="returnTo" value={`/admin/instructors/${id}?from=${from}&to=${to}`} />
                                    <Button type="submit" size="xs" variant="outline">
                                      Mark paid
                                    </Button>
                                  </form>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </Table>
                    )}
                  </div>
                </Modal>
                {pay ? (
                  pay.hasPayout ? (
                    <Badge variant="outline">Payout created</Badge>
                  ) : (
                    <form action={createPayoutAction}>
                      <input type="hidden" name="instructorId" value={id} />
                      <input type="hidden" name="from" value={from} />
                      <input type="hidden" name="to" value={to} />
                      <Button type="submit" size="sm" disabled={pay.minutes === 0}>
                        Create payout
                      </Button>
                    </form>
                  )
                ) : null}
              </div>
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium">
              Lessons <span className="font-normal text-muted-foreground">· {lessons.upcoming.length} upcoming</span>
            </h2>
            {ordered.length > LESSON_ROWS ? (
              <Modal title={`All lessons · ${instructor.name}`} trigger={`View all ${ordered.length}`} triggerSize="xs" triggerVariant="ghost" className="max-w-4xl">
                <LessonTable rows={ordered} />
              </Modal>
            ) : null}
          </div>
          {ordered.length ? <LessonTable rows={ordered.slice(0, LESSON_ROWS)} /> : <Empty>No lessons yet.</Empty>}
        </section>
      </div>
    </AdminShell>
  );
}

type LessonRow = Awaited<ReturnType<typeof getInstructorLessons>>["upcoming"][number];

function LessonTable({ rows }: { rows: LessonRow[] }) {
  return (
    <Table>
      <thead>
        <tr>
          <th>Date</th>
          <th>Learner</th>
          <th>Vehicle</th>
          <th>Type</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((l) => (
          <tr key={l.id}>
            <td>
              <Link className="underline underline-offset-4" href={`/admin/schedule?date=${ymd(l.startsAt)}&lesson=${l.id}`}>{formatDateTime(l.startsAt)} · {l.durationMinutes} min</Link>
            </td>
            <td>
              {l.studentId ? (
                <Link href={`/admin/students/${l.studentId}`} className="underline-offset-4 hover:underline">
                  {l.who}
                </Link>
              ) : (
                l.who
              )}
            </td>
            <td>{l.vehicleName ?? "—"}</td>
            <td className="capitalize">{l.kind.replace("_", " ")}</td>
            <td>
              <Badge variant={l.status === "completed" ? "secondary" : l.status === "scheduled" ? "default" : "destructive"}>{l.status.replace("_", " ")}</Badge>
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
