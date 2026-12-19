import { IconArrowUpRight as ArrowUpRight, IconCalendarWeek as CalendarDays, IconChevronRight as ChevronRight } from "@tabler/icons-react";
import Link from "next/link";
import { VehiclePortrait } from "@/features/admin/fleet/vehicle-portrait";
import { AdminShell } from "@/components/shell/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { sendDueReminders, setFineStatus } from "@/features/admin/fleet/actions";
import { ymd } from "@/server/scheduling/rules";
import { getFleetOverview } from "@/features/admin/fleet/queries";
import { first, Notice, PaperBadge } from "@/features/admin/fleet/ui";
import { matchesSearch, pick } from "@/features/admin/list";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, FilterChips, SearchForm, Section, Select, Table, Toolbar } from "@/features/admin/ui";
import { formatDateTime, formatInr } from "@/lib/format";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "Vehicles" };
export const dynamic = "force-dynamic";

export default async function VehiclesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("admin");
  const sp = await searchParams;
  const q = pick(sp.q);
  const o = await getFleetOverview();
  const reminded = first(sp.reminded);
  const fine = first(sp.fine);

  const options = [
    {value:"all",label:"Fleet"}, {value:"available",label:"Available"}, {value:"assigned",label:"Assigned"},
    {value:"attention",label:"Needs attention"}, {value:"retired",label:"Retired"},
  ];
  const status = options.find(item => item.value === pick(sp.status))?.value ?? "all";
  const hrefFor = (v: string) => `/admin/vehicles?status=${v}&q=${encodeURIComponent(q ?? "")}`;
  const back = encodeURIComponent(hrefFor(status));
  const fleet = o.vehicles.filter(v => matchesSearch(q,v.name,v.regNumber)).map(v => {
    const due = o.due.find(item => item.vehicleId === v.id);
    const group = v.status === "retired" ? "retired" : v.status !== "available" || due ? "attention"
      : v.booking && ymd(v.booking.startsAt) === o.today ? "assigned" : "available";
    return {...v, due, group};
  });
  const columns = options.filter(option => status === "all" ? !["all","retired"].includes(option.value) : option.value === status);
  return (
    <AdminShell
      title="Vehicles"
      actions={
        <form action={sendDueReminders}>
          <Button type="submit" size="sm" variant="outline">
            Send due reminders
          </Button>
        </form>
      }
    >
      <div className="flex flex-col gap-6">
        <Notice error={first(sp.error)}>
          {reminded != null ? `Reminders sent for ${reminded} due item(s).` : fine ? (fine === "traced" ? "Fine saved and traced to a lesson." : "Fine saved. No lesson was running in that vehicle at that time (untraced).") : first(sp.saved) ? "Saved." : null}
        </Notice>

        <Toolbar
          actions={
            <>
              <SearchForm q={q} keep={{ status }} placeholder="Search name or registration" />
              <Link href="/admin/vehicles/new" className={buttonVariants()}>
                Add vehicle
              </Link>
            </>
          }
        >
          <FilterChips options={options} active={status} hrefFor={hrefFor} />
        </Toolbar>

        <div className="work-board readiness">
          {columns.map(column => {
            const group = fleet.filter(v => v.group === column.value);
            return <section key={column.value}>
              <h2>{column.label} <small>{group.length}</small></h2>
              {!group.length && <Empty>{q ? "No matching vehicles." : "No vehicles in this group."}</Empty>}
              {group.map(v => {
                const detail = `/admin/vehicles/${v.id}?back=${back}`;
                const issue = v.due;
                const booking = v.booking;
                return <article key={v.id} className="work-ticket readiness-card">
                  <Link href={detail} className="vehicle-name">
                    <div className="vehicle-art"><VehiclePortrait type={v.type} name={v.name} /></div>
                    <span><strong>{v.name}</strong><small>{v.regNumber}</small></span>
                    <ArrowUpRight className="shrink-0" size={16} aria-hidden />
                  </Link>
                  {v.status !== "available" && <Link className="work-danger" href={detail+"#maintenance"}>{v.status.replace("_"," ")} · View history</Link>}
                  {issue && <a className={issue.days < 0 ? "work-danger" : "work-warn"} href={detail+"#papers"}>
                    {issue.label} · {issue.days < 0 ? -issue.days+" days overdue" : issue.days === 0 ? "Due today" : "Due in "+issue.days+" days"}
                  </a>}
                  {booking ? <Link href={`/admin/schedule?date=${ymd(booking.startsAt)}&view=vehicles&lesson=${booking.id}`}><CalendarDays size={15} aria-hidden />Lesson · {formatDateTime(booking.startsAt)}</Link>
                    : v.status === "available" && <Link href={`/admin/schedule?view=vehicles&resource=${v.id}`}><CalendarDays size={15} aria-hidden />Find a booking time<ChevronRight size={14} aria-hidden /></Link>}
                  <footer><span>Month to date</span><span>{formatInr(v.cost.fuel + v.cost.service + v.cost.repair)}</span></footer>
                </article>;
              })}
            </section>;
          })}
        </div>
        <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr_1fr]">
          <Card data-stat="" size="sm">
            <CardHeader><CardTitle className="text-sm text-muted-foreground">Running cost this month</CardTitle></CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tabular-nums">{formatInr(o.monthTotal)}</div>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {([["Fuel", "fuel"], ["Services", "service"], ["Repairs", "repair"]] as const).map(([label, key]) => (
                  <span key={key}>{label} <span className="text-muted-foreground tabular-nums">{formatInr(o.vehicles.reduce((t, v) => t + v.cost[key], 0))}</span></span>
                ))}
              </p>
            </CardContent>
          </Card>
          <Card data-stat="" size="sm">
            <CardHeader><CardTitle className="text-sm text-muted-foreground">Due soon ({o.due.length})</CardTitle></CardHeader>
            <CardContent>
              {o.due.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing due in the next 14 days.</p>
              ) : (
                <ul className="flex flex-col gap-2 text-sm">
                  {o.due.map((d) => (
                    <li key={`${d.vehicleId}-${d.paper}`} className="flex items-center justify-between gap-2">
                      <a href={`/admin/vehicles/${d.vehicleId}?back=${back}#papers`} className="hover:underline">
                        {d.vehicle} · {d.label}
                      </a>
                      <PaperBadge date={d.date} today={o.today} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card data-stat="" size="sm">
            <CardHeader><CardTitle className="text-sm text-muted-foreground">Keeps breaking down (180 days)</CardTitle></CardHeader>
            <CardContent>
              {o.ranking.length === 0 ? (
                <p className="text-sm text-muted-foreground">No breakdowns logged.</p>
              ) : (
                <ol className="flex flex-col gap-2 text-sm">
                  {o.ranking.slice(0, 5).map((r, i) => (
                    <li key={r.vehicleId} className="flex items-center justify-between gap-2">
                      <Link href={`/admin/vehicles/${r.vehicleId}`} className="hover:underline">
                        {i + 1}. {r.vehicle}
                      </Link>
                      <span className="text-muted-foreground tabular-nums">
                        {r.count} breakdown{r.count === 1 ? "" : "s"} · {formatInr(r.repairCostInr)}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>

        <Section title="Fines">
          <p className="text-xs text-muted-foreground">Add a fine from the vehicle&apos;s own page; it is traced to the lesson that was running.</p>
          {o.fines.length === 0 ? (
            <Empty>No fines recorded.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Vehicle</th>
                  <th>Amount</th>
                  <th>Reason</th>
                  <th>Instructor / student</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {o.fines.map((f) => (
                  <tr key={f.id}>
                    <td>{formatDateTime(f.occurredAt)}</td>
                    <td>
                      <Link href={`/admin/vehicles/${f.vehicleId}`} className="hover:underline">
                        {f.vehicle}
                      </Link>
                    </td>
                    <td className="tabular-nums">{formatInr(f.amountInr)}</td>
                    <td>{f.reason}</td>
                    <td>{f.lessonId ? `${f.instructor ?? "?"} / ${f.student ?? "?"}` : <Badge variant="outline">untraced</Badge>}</td>
                    <td>
                      <form action={setFineStatus} className="flex items-center gap-2">
                        <input type="hidden" name="fineId" value={f.id} />
                        <input type="hidden" name="returnTo" value="/admin/vehicles" />
                        <Select name="status" defaultValue={f.status} className="w-28">
                          <option value="unpaid">Unpaid</option>
                          <option value="paid">Paid</option>
                          <option value="recovered">Recovered</option>
                        </Select>
                        <Button type="submit" size="sm" variant="outline">
                          Save
                        </Button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Section>
      </div>
    </AdminShell>
  );
}
