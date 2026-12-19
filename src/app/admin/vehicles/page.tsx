import { CarFront, Wrench, CalendarClock, Wallet, Plus } from "lucide-react";
import Link from "next/link";
import { AdminShell } from "@/components/shell/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { sendDueReminders, setFineStatus } from "@/features/admin/fleet/actions";
import { PAPER_FIELDS, paperStatus } from "@/features/admin/fleet/papers";
import { getFleetOverview } from "@/features/admin/fleet/queries";
import { first, Notice, PaperBadge } from "@/features/admin/fleet/ui";
import { matchesSearch, pick } from "@/features/admin/list";
import { Empty, Summary, FilterChips, ROW, RowLink, SearchForm, Section, Select, StatCard, Table, Toolbar } from "@/features/admin/ui";
import { formatDateTime, formatInr } from "@/lib/format";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "Vehicles" };
export const dynamic = "force-dynamic";

const STATUS_VARIANT = { available: "secondary", in_service: "outline", breakdown: "destructive", retired: "ghost" } as const;

export default async function VehiclesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("admin");
  const sp = await searchParams;
  const q = pick(sp.q);
  const o = await getFleetOverview();
  const reminded = first(sp.reminded);
  const fine = first(sp.fine);

  const inUse = o.vehicles.filter((v) => v.status !== "retired");
  const available = inUse.filter((v) => v.status === "available");
  const cars = available.filter((v) => v.type === "car").length;
  const broken = inUse.filter((v) => v.status === "breakdown").length;
  const inService = inUse.filter((v) => v.status === "in_service").length;
  const overdue = o.due.filter((d) => d.status === "expired").length;
  const filters = [
    { value: "all", label: "All" }, { value: "available", label: "Available" },
    { value: "off", label: "Off the road" }, { value: "retired", label: "Retired" },
  ];
  const status = filters.find(f => f.value === pick(sp.status))?.value ?? "all";
  const rows = o.vehicles.filter((v) =>
    (status === "all" || (status === "off" ? v.status === "breakdown" || v.status === "in_service" : v.status === status))
    && matchesSearch(q, v.name, v.regNumber));

  return (
    <AdminShell
      title="Vehicles"
      actions={
        <>
          <form action={sendDueReminders}>
            <Button type="submit" size="sm" variant="outline">Send due reminders</Button>
          </form>
          <Link href="/admin/vehicles/new" className={buttonVariants()}><Plus/> Add vehicle</Link>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <Notice error={first(sp.error)}>
          {reminded != null ? `Reminders sent for ${reminded} due item(s).` : fine ? (fine === "traced" ? "Fine saved and traced to a lesson." : "Fine saved. No lesson was running in that vehicle at that time (untraced).") : first(sp.saved) ? "Saved." : null}
        </Notice>

        <Summary>
          <StatCard icon={CarFront} label="Available" value={available.length} hint={<> of {inUse.length} · {cars} car{cars === 1 ? "" : "s"}, {available.length - cars} scooter{available.length - cars === 1 ? "" : "s"}</>} />
          <StatCard icon={Wrench} label="Off the road" value={broken + inService} hint={<> {broken} broken down · {inService} in service</>} />
          <StatCard icon={CalendarClock} label="Due in 14 days" value={o.due.length} hint={<> <span className={overdue > 0 ? "font-medium text-destructive" : ""}>{overdue} overdue</span></>} />
          <StatCard icon={Wallet} label="Running cost" value={formatInr(o.monthTotal)} hint={<> This month · fuel, service, repairs</>} />
        </Summary>

        <Toolbar actions={<SearchForm q={q} placeholder="Search name or registration" keep={{ status }} />}>
          <FilterChips active={status} options={filters} hrefFor={value => `/admin/vehicles?${new URLSearchParams({ status: value, q: q ?? "" })}`}/>
        </Toolbar>

        {rows.length === 0 ? (
          <Empty>{q || status !== "all" ? "No matching vehicles." : "No vehicles yet."}</Empty>
        ) : (
          <Table className="directory">
            <thead>
              <tr>
                <th>Vehicle</th>
                <th>Type</th>
                <th>Status</th>
                <th>Papers &amp; compliance</th>
                <th className="text-right">Month spend</th>
                <th className="text-right">Breakdowns (90d)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((v) => {
                const monthSpend = v.cost.fuel + v.cost.service + v.cost.repair;
                const expiredPapers = PAPER_FIELDS.filter((p) => paperStatus(v[p.key], o.today) === "expired");
                const duePapers = PAPER_FIELDS.filter((p) => paperStatus(v[p.key], o.today) === "due");
                const flaggedPapers = [...expiredPapers, ...duePapers];
                return (
                  <tr key={v.id} className={ROW}>
                    <td data-label="Vehicle">
                      <RowLink href={`/admin/vehicles/${v.id}`}>{v.name}</RowLink>
                      <div className="font-mono text-xs text-muted-foreground">{v.regNumber}</div>
                    </td>
                    <td data-label="Type" className="text-muted-foreground">
                      {v.type === "car" ? "Car" : "Two-wheeler"}
                      {v.dualControl ? " · Dual" : ""}
                    </td>
                    <td data-label="Status">
                      <Badge variant={STATUS_VARIANT[v.status]} className="capitalize">
                        {v.status.replace("_", " ")}
                      </Badge>
                    </td>
                    <td data-label="Papers &amp; compliance">
                      {flaggedPapers.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {flaggedPapers.map((p) => (
                            <span key={p.key} className="inline-flex items-center gap-1.5">
                              <span className="text-xs text-muted-foreground">{p.label}</span>
                              <PaperBadge date={v[p.key]} today={o.today} />
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">All current</span>
                      )}
                    </td>
                    <td data-label="Month spend" className="text-right tabular-nums">
                      <div className="font-medium text-foreground">{formatInr(monthSpend)}</div>
                      <div className="text-xs text-muted-foreground">
                        {formatInr(v.cost.fuel)} fuel · {formatInr(v.cost.service)} svc
                      </div>
                    </td>
                    <td data-label="Breakdowns (90d)" className="text-right tabular-nums">
                      <span className={v.cost.breakdowns90 > 0 ? "font-medium text-destructive" : "text-muted-foreground"}>
                        {v.cost.breakdowns90}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          <Section
            title="Due soon"
            actions={<span className="text-xs tabular-nums text-muted-foreground">{o.due.length} item{o.due.length === 1 ? "" : "s"}</span>}
          >
            {o.due.length === 0 ? (
              <Empty>Nothing due in the next 14 days.</Empty>
            ) : (
              <ul className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border/80 bg-card text-sm">
                {o.due.map((d) => (
                  <li key={`${d.vehicleId}-${d.paper}`} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <Link href={`/admin/vehicles/${d.vehicleId}`} className="truncate font-medium hover:underline">
                      {d.vehicle} <span className="font-normal text-muted-foreground">· {d.label}</span>
                    </Link>
                    <PaperBadge date={d.date} today={o.today} />
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Breakdowns (180 days)">
            {o.ranking.length === 0 ? (
              <Empty>No breakdowns logged.</Empty>
            ) : (
              <ol className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border/80 bg-card text-sm">
                {o.ranking.slice(0, 5).map((r) => (
                  <li key={r.vehicleId} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <Link href={`/admin/vehicles/${r.vehicleId}`} className="truncate font-medium hover:underline">
                      {r.vehicle}
                    </Link>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {r.count} breakdown{r.count === 1 ? "" : "s"} · {formatInr(r.repairCostInr)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>

        <Section title="Fines" actions={<span className="text-xs text-muted-foreground">Log fines from each vehicle&apos;s page</span>}>
          {o.fines.length === 0 ? (
            <Empty>No fines recorded.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Vehicle</th>
                  <th className="text-right">Amount</th>
                  <th>Reason</th>
                  <th>Instructor / student</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {o.fines.map((f) => (
                  <tr key={f.id}>
                    <td className="tabular-nums text-muted-foreground">{formatDateTime(f.occurredAt)}</td>
                    <td>
                      <Link href={`/admin/vehicles/${f.vehicleId}`} className="font-medium hover:underline">
                        {f.vehicle}
                      </Link>
                    </td>
                    <td className="text-right tabular-nums">{formatInr(f.amountInr)}</td>
                    <td>{f.reason}</td>
                    <td className="text-muted-foreground">{f.lessonId ? `${f.instructor ?? "?"} / ${f.student ?? "?"}` : <Badge variant="outline">untraced</Badge>}</td>
                    <td>
                      <form action={setFineStatus} className="flex items-center gap-2">
                        <input type="hidden" name="fineId" value={f.id} />
                        <input type="hidden" name="returnTo" value="/admin/vehicles" />
                        <Select name="status" defaultValue={f.status} className="h-8 w-28 text-xs">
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
