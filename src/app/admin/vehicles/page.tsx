import Link from "next/link";
import { AdminShell } from "@/components/shell/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { sendDueReminders, setFineStatus } from "@/features/admin/fleet/actions";
import { PAPER_FIELDS } from "@/features/admin/fleet/papers";
import { getFleetOverview } from "@/features/admin/fleet/queries";
import { first, Notice, PaperBadge } from "@/features/admin/fleet/ui";
import { matchesSearch, pick } from "@/features/admin/list";
import { Empty, ROW, RowLink, SearchForm, Section, Select, StatCard, Table, Toolbar } from "@/features/admin/ui";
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
  const rows = o.vehicles.filter((v) => matchesSearch(q, v.name, v.regNumber));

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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard label="Available" value={available.length} hint={`of ${inUse.length} · ${cars} car${cars === 1 ? "" : "s"}, ${available.length - cars} scooter${available.length - cars === 1 ? "" : "s"}`} />
          <StatCard label="Off the road" value={broken + inService} hint={`${broken} broken down · ${inService} in service`} />
          <StatCard label="Papers or service due in 14 days" value={o.due.length} hint={`${overdue} overdue`} />
        </div>

        <Toolbar
          actions={
            <Link href="/admin/vehicles/new" className={buttonVariants()}>
              Add vehicle
            </Link>
          }
        >
          <SearchForm q={q} placeholder="Search name or registration" />
        </Toolbar>

        {rows.length === 0 ? (
          <Empty>{q ? "No vehicles match your search." : "No vehicles yet."}</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Vehicle</th>
                <th>Status</th>
                {PAPER_FIELDS.map((p) => (
                  <th key={p.key}>{p.label}</th>
                ))}
                <th>This month (fuel / service / repair)</th>
                <th>Breakdowns 90d</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((v) => (
                <tr key={v.id} className={ROW}>
                  <td>
                    <RowLink href={`/admin/vehicles/${v.id}`}>{v.name}</RowLink>
                    <div className="text-xs text-muted-foreground">
                      {v.regNumber} · {v.type === "car" ? "Car" : "Two-wheeler"}
                      {v.dualControl ? " · dual control" : ""}
                    </div>
                  </td>
                  <td>
                    <Badge variant={STATUS_VARIANT[v.status]}>{v.status.replace("_", " ")}</Badge>
                  </td>
                  {PAPER_FIELDS.map((p) => (
                    <td key={p.key}>
                      <PaperBadge date={v[p.key]} today={o.today} />
                    </td>
                  ))}
                  <td className="tabular-nums">
                    {formatInr(v.cost.fuel)} / {formatInr(v.cost.service)} / {formatInr(v.cost.repair)}
                  </td>
                  <td className="tabular-nums">{v.cost.breakdowns90}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          <StatCard label="Running cost this month" value={formatInr(o.monthTotal)} hint="Fuel + services + repairs" className="self-start" />
          <Section title={`Due soon (${o.due.length})`}>
            {o.due.length === 0 ? (
              <Empty>Nothing due in the next 14 days.</Empty>
            ) : (
              <ul className="flex flex-col gap-1.5 rounded-2xl p-3 text-sm ring-1 ring-foreground/10">
                {o.due.map((d) => (
                  <li key={`${d.vehicleId}-${d.paper}`} className="flex items-center justify-between gap-2">
                    <Link href={`/admin/vehicles/${d.vehicleId}`} className="hover:underline">
                      {d.vehicle} · {d.label}
                    </Link>
                    <PaperBadge date={d.date} today={o.today} />
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Keeps breaking down (180 days)">
            {o.ranking.length === 0 ? (
              <Empty>No breakdowns logged.</Empty>
            ) : (
              <ol className="flex flex-col gap-1.5 rounded-2xl p-3 text-sm ring-1 ring-foreground/10">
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
          </Section>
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
