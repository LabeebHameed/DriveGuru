import { CarFront, Gauge, Wallet, Wrench } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/components/shell/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addFine, logFuel, logService, reportBreakdownAction, resolveBreakdown, setFineStatus, updateVehicle } from "@/features/admin/fleet/actions";
import { PAPER_FIELDS } from "@/features/admin/fleet/papers";
import { getVehicleDetail } from "@/features/admin/fleet/queries";
import { F, first, Notice } from "@/features/admin/fleet/ui";
import { Empty, Summary, Section, Select, StatCard, Table, Textarea } from "@/features/admin/ui";
import { formatDateTime, formatInr, formatYmd } from "@/lib/format";
import { requireRole } from "@/server/auth/session";
import { ymd } from "@/server/scheduling/rules";

export const dynamic = "force-dynamic";

export default async function VehiclePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("admin");
  const { id } = await params;
  const sp = await searchParams;
  const d = await getVehicleDetail(id).catch(() => null);
  if (!d) notFound();
  const { vehicle: v } = d;
  const today = ymd(new Date());
  const moved = first(sp.moved);
  const unresolved = first(sp.unresolved);
  const open = d.breakdowns.filter((b) => !b.resolvedAt);
  const back = `/admin/vehicles/${id}`;

  return (
    <AdminShell
      title={`${v.name} · ${v.regNumber}`}
      actions={
        <Link href="/admin/vehicles" className="text-sm text-muted-foreground hover:underline">
          All vehicles
        </Link>
      }
    >
      <div className="flex flex-col gap-5">
        <Notice error={first(sp.error)}>
          {moved != null
            ? `Breakdown reported. ${moved} lesson(s) moved to another car${Number(unresolved) > 0 ? `, ${unresolved} could not be placed (admins notified; fix them on the schedule)` : ""}.`
            : first(sp.fine)
              ? first(sp.fine) === "traced"
                ? "Fine saved and traced to a lesson."
                : "Fine saved. No lesson was running at that time (untraced)."
              : first(sp.saved)
                ? "Saved."
                : null}
        </Notice>

        <Summary>
          <StatCard icon={CarFront} label="Status" value={<Badge variant={v.status === "breakdown" ? "destructive" : "secondary"}>{v.status.replace("_", " ")}</Badge>} hint={`${v.type === "car" ? "Car" : "Two-wheeler"}${v.dualControl ? " · dual control" : ""}`} />
          <StatCard icon={Gauge} label="Odometer" value={`${v.odometerKm.toLocaleString("en-IN")} km`} />
          <StatCard icon={Wallet} label="Cost per km" value={d.costPerKm == null ? "—" : formatInr(Math.round(d.costPerKm * 100) / 100)} hint={d.costPerKm == null ? "Needs two odometer readings" : "Fuel + service over logged km"} />
          <StatCard icon={Wrench} label="Open breakdowns" value={open.length} />
        </Summary>

        <Section title="Details and papers">
          <form action={updateVehicle} className="grid items-end gap-4 rounded-2xl p-5 sm:grid-cols-2 ring-1 ring-foreground/10">
            <input type="hidden" name="id" value={v.id} />
            <F label="Name">
              <Input name="name" defaultValue={v.name} required />
            </F>
            <F label="Status">
              <Select name="status" defaultValue={v.status}>
                <option value="available">Available</option>
                <option value="in_service">In service</option>
                <option value="breakdown">Breakdown</option>
                <option value="retired">Retired</option>
              </Select>
            </F>
            <F label="Contact person (breakdown alerts)">
              <Select name="contactUserId" defaultValue={v.contactUserId ?? ""}>
                <option value="">None</option>
                {d.staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.role})
                  </option>
                ))}
              </Select>
            </F>
            <F label="Odometer (km)">
              <Input name="odometerKm" type="number" min={0} defaultValue={v.odometerKm} />
            </F>
            {PAPER_FIELDS.map((p) => (
              <F key={p.key} label={p.label}>
                <Input name={p.key} type="date" defaultValue={v[p.key] ?? ""} />
              </F>
            ))}
            <label className="flex items-center gap-2 pb-2 text-sm">
              <input type="checkbox" name="dualControl" defaultChecked={v.dualControl} /> Dual control
            </label>
            <Button type="submit">Save</Button>
          </form>
        </Section>

        <div className="grid gap-5 xl:grid-cols-2">
          <Section title="Report breakdown">
            <form action={reportBreakdownAction} className="flex flex-col gap-3 rounded-2xl p-4 ring-1 ring-foreground/10">
              <input type="hidden" name="vehicleId" value={v.id} />
              <F label="What happened?">
                <Textarea name="description" required placeholder="Won't start, flat battery…" />
              </F>
              <p className="text-xs text-muted-foreground">Marks the car as broken down, alerts the contact person and admins, and moves its upcoming lessons to another car.</p>
              <Button type="submit" variant="destructive" className="self-start">
                Report breakdown
              </Button>
            </form>
          </Section>

          <Section title="Breakdowns">
            {d.breakdowns.length === 0 ? (
              <Empty>No breakdowns logged.</Empty>
            ) : (
              <ul className="flex flex-col gap-2">
                {d.breakdowns.map((b) => (
                  <li key={b.id} className="flex flex-col gap-2 rounded-2xl p-3 text-sm ring-1 ring-foreground/10">
                    <div className="flex items-center justify-between gap-2">
                      <span>{b.description}</span>
                      <span className="text-xs text-muted-foreground">{formatDateTime(b.reportedAt)}</span>
                    </div>
                    {b.resolvedAt ? (
                      <span className="text-xs text-muted-foreground">
                        Resolved {formatDateTime(b.resolvedAt)} · repair {formatInr(b.repairCostInr ?? 0)}
                      </span>
                    ) : (
                      <form action={resolveBreakdown} className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="breakdownId" value={b.id} />
                        <input type="hidden" name="vehicleId" value={v.id} />
                        <F label="Repair cost (INR)">
                          <Input name="repairCostInr" type="number" min={0} required defaultValue={0} />
                        </F>
                        <Button type="submit" size="sm">
                          Resolve, back in service
                        </Button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Log service">
            <form action={logService} className="grid items-end gap-4 rounded-2xl p-5 sm:grid-cols-2 ring-1 ring-foreground/10">
              <input type="hidden" name="vehicleId" value={v.id} />
              <F label="Date">
                <Input name="servicedOn" type="date" defaultValue={today} required />
              </F>
              <F label="Cost (INR)">
                <Input name="costInr" type="number" min={0} required />
              </F>
              <F label="Odometer (km)">
                <Input name="odometerKm" type="number" min={0} />
              </F>
              <F label="Next service due">
                <Input name="nextServiceDueOn" type="date" />
              </F>
              <F label="Notes" className="col-span-full">
                <Input name="notes" />
              </F>
              <Button type="submit">Log service</Button>
            </form>
            {d.services.length ? (
              <Table>
                <tbody>
                  {d.services.map((s) => (
                    <tr key={s.id}>
                      <td>{formatYmd(s.servicedOn)}</td>
                      <td className="tabular-nums">{formatInr(s.costInr)}</td>
                      <td className="tabular-nums">{s.odometerKm != null ? `${s.odometerKm} km` : "—"}</td>
                      <td className="text-muted-foreground">{s.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : null}
          </Section>

          <Section title="Log fuel">
            <form action={logFuel} className="grid items-end gap-4 rounded-2xl p-5 sm:grid-cols-2 ring-1 ring-foreground/10">
              <input type="hidden" name="vehicleId" value={v.id} />
              <F label="Date">
                <Input name="filledOn" type="date" defaultValue={today} required />
              </F>
              <F label="Litres">
                <Input name="litres" type="number" min={0} required />
              </F>
              <F label="Cost (INR)">
                <Input name="costInr" type="number" min={0} required />
              </F>
              <F label="Odometer (km)">
                <Input name="odometerKm" type="number" min={0} />
              </F>
              <Button type="submit">Log fuel</Button>
            </form>
            {d.fuel.length ? (
              <Table>
                <tbody>
                  {d.fuel.map((f) => (
                    <tr key={f.id}>
                      <td>{formatYmd(f.filledOn)}</td>
                      <td className="tabular-nums">{f.litres} L</td>
                      <td className="tabular-nums">{formatInr(f.costInr)}</td>
                      <td className="tabular-nums">{f.odometerKm != null ? `${f.odometerKm} km` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : null}
          </Section>
        </div>

        <Section title="Fines">
          <form action={addFine} className="grid items-end gap-4 rounded-2xl p-5 sm:grid-cols-2 ring-1 ring-foreground/10">
            <input type="hidden" name="vehicleId" value={v.id} />
            <input type="hidden" name="returnTo" value={back} />
            <F label="Date and time">
              <Input name="occurredAt" type="datetime-local" required />
            </F>
            <F label="Amount (INR)">
              <Input name="amountInr" type="number" min={0} required />
            </F>
            <F label="Reason" className="min-w-56 flex-1">
              <Input name="reason" required />
            </F>
            <Button type="submit">Add and trace</Button>
          </form>
          {d.fines.length === 0 ? (
            <Empty>No fines for this vehicle.</Empty>
          ) : (
            <Table>
              <tbody>
                {d.fines.map((f) => (
                  <tr key={f.id}>
                    <td>{formatDateTime(f.occurredAt)}</td>
                    <td className="tabular-nums">{formatInr(f.amountInr)}</td>
                    <td>{f.reason}</td>
                    <td>{f.lessonId ? `${f.instructor ?? "?"} / ${f.student ?? "?"}` : <Badge variant="outline">untraced</Badge>}</td>
                    <td>
                      <form action={setFineStatus} className="flex items-center gap-2">
                        <input type="hidden" name="fineId" value={f.id} />
                        <input type="hidden" name="returnTo" value={back} />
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

        <Section title="Upcoming lessons in this vehicle">
          {d.upcoming.length === 0 ? (
            <Empty>No upcoming lessons.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Student</th>
                  <th>Instructor</th>
                  <th>Kind</th>
                </tr>
              </thead>
              <tbody>
                {d.upcoming.map((l) => (
                  <tr key={l.id}>
                    <td>{formatDateTime(l.startsAt)}</td>
                    <td>{l.student ?? "—"}</td>
                    <td>{l.instructor}</td>
                    <td>{l.kind}</td>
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
