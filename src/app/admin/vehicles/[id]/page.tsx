import { IconArrowLeft as ArrowLeft } from "@tabler/icons-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/components/shell/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addFine, logFuel, logService, reportBreakdownAction, resolveBreakdown, rotateQrAction, setFineStatus } from "@/features/admin/fleet/actions";
import { VehicleProfile } from "@/features/admin/fleet/vehicle-profile";
import { Modal } from "@/features/admin/ui/modal";
import { getVehicleDetail } from "@/features/admin/fleet/queries";
import { F, first, Notice } from "@/features/admin/fleet/ui";
import { Empty, Section, Select, Table, Textarea } from "@/features/admin/ui";
import { formatDateTime, formatInr, formatYmd } from "@/lib/format";
import { requireRole } from "@/server/auth/session";
import { assignmentHistory } from "@/server/routing/fleet";
import { ymd } from "@/server/scheduling/rules";

export const metadata = { title: "Vehicle" };
export const dynamic = "force-dynamic";

export default async function VehiclePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("admin");
  const { id } = await params;
  const sp = await searchParams;
  const d = await getVehicleDetail(id).catch(() => null);
  if (!d) notFound();
  const { vehicle: v } = d;
  const checkouts = await assignmentHistory(id);
  const today = ymd(new Date());
  const moved = first(sp.moved);
  const unresolved = first(sp.unresolved);
  const open = d.breakdowns.filter((b) => !b.resolvedAt);
  const back = `/admin/vehicles/${id}`;
  const returnTo = first(sp.back);
  const listHref = returnTo?.startsWith("/admin/vehicles?") ? returnTo : "/admin/vehicles";
  const unpaidFines = d.fines.filter((f) => f.status === "unpaid");

  return (
    <AdminShell
      title={v.name} actions={<Link className="work-chip" href={`/admin/schedule?view=vehicles&resource=${id}`}>Schedule</Link>}>
      <div className="flex flex-col gap-6">
        <Notice error={first(sp.error)}>
          {moved != null
            ? `Breakdown reported. ${moved} lesson(s) moved to another car${Number(unresolved) > 0 ? `, ${unresolved} could not be placed (admins notified; fix them on the schedule)` : ""}.`
            : first(sp.fine)
              ? first(sp.fine) === "traced"
                ? "Fine saved and traced to a lesson."
                : "Fine saved. No lesson was running at that time (untraced)."
              : first(sp.qr)
                ? "QR secret rotated. Print a new sticker: the old ones no longer work."
                : first(sp.saved)
                  ? "Saved."
                  : null}
        </Notice>

        <nav aria-label="Vehicle sections" className="flex flex-wrap items-center gap-2">
          <Link href={listHref} className="work-chip"><ArrowLeft size={14} aria-hidden />Vehicles</Link>
          <a className="work-chip" href="#papers">Documents</a>
          <a className="work-chip" href="#maintenance">Maintenance</a>
        </nav>
        <section className="vehicle-detail-panel flex flex-col gap-4 rounded-2xl p-4 sm:p-5">
          <VehicleProfile
            key={first(sp.saved)} back={first(sp.back)}
            vehicle={{
              id: v.id,
              name: v.name,
              regNumber: v.regNumber,
              type: v.type,
              status: v.status,
              dualControl: v.dualControl,
              odometerKm: v.odometerKm,
              contactUserId: v.contactUserId,
              insuranceExpiresOn: v.insuranceExpiresOn,
              pucExpiresOn: v.pucExpiresOn,
              fitnessExpiresOn: v.fitnessExpiresOn,
              nextServiceDueOn: v.nextServiceDueOn,
            }}
            staff={d.staff}
            contactName={d.staff.find((s) => s.id === v.contactUserId)?.name ?? null}
            today={today}
          />

        </section>
        <section className="vehicle-detail-panel flex flex-col gap-3 rounded-2xl p-4 sm:p-5" id="maintenance">
          <h2 className="text-base font-semibold">Maintenance & costs</h2>
          <div className="flex flex-col divide-y border-t text-sm [&>div]:py-2">
            {/* QR sticker and check-outs */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-muted-foreground">QR sticker and check-outs</span>
                <div className="flex flex-wrap items-center gap-x-3">
                  {checkouts[0] && !checkouts[0].endedAt ? (
                    <span className="font-medium">Out with {checkouts[0].instructorName} since {formatDateTime(checkouts[0].startedAt)}</span>
                  ) : (
                    <span className="text-muted-foreground">In the yard</span>
                  )}
                  <span className="text-muted-foreground">{checkouts.length} recent check-out{checkouts.length === 1 ? "" : "s"}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Modal title={`Check-outs · ${v.name}`} trigger="History" triggerVariant="outline" triggerSize="sm" className="max-w-2xl">
                  {checkouts.length === 0 ? (
                    <Empty>This car has not been checked out yet.</Empty>
                  ) : (
                    <Table>
                      <thead>
                        <tr>
                          <th>Instructor</th>
                          <th>Out</th>
                          <th>Back</th>
                          <th className="text-right">Odometer</th>
                        </tr>
                      </thead>
                      <tbody>
                        {checkouts.map((c) => (
                          <tr key={c.id}>
                            <td>{c.instructorName}</td>
                            <td className="whitespace-nowrap">{formatDateTime(c.startedAt)}</td>
                            <td className="whitespace-nowrap">{c.endedAt ? formatDateTime(c.endedAt) : <Badge>Out now</Badge>}</td>
                            <td className="text-right tabular-nums">
                              {c.startOdometerKm != null ? `${c.startOdometerKm}` : "—"}
                              {c.endOdometerKm != null ? ` → ${c.endOdometerKm} km` : c.startOdometerKm != null ? " km" : ""}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  )}
                </Modal>
                <Modal title="Rotate QR secret" trigger="Rotate secret" triggerVariant="outline" triggerSize="sm">
                  <form action={rotateQrAction} className="flex flex-col gap-3">
                    <input type="hidden" name="vehicleId" value={v.id} />
                    <p className="text-sm text-muted-foreground">Every sticker already on this car stops working at once. Do this when a sticker is lost or copied, then print and fit a new one.</p>
                    <Button type="submit" variant="destructive" className="self-start">
                      Rotate secret
                    </Button>
                  </form>
                </Modal>
                <Link href={`/admin/vehicles/${v.id}/qr`} className={buttonVariants({ size: "sm" })}>
                  Print QR
                </Link>
              </div>
            </div>

            {/* Breakdowns */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-muted-foreground">Breakdowns</span>
                <div className="flex flex-wrap items-center gap-x-3">
                  {open.length ? (
                    <span className="font-medium text-destructive">{open.length} open · {open[0]!.description}</span>
                  ) : (
                    <span className="text-emerald-700 dark:text-emerald-400">✓ None open</span>
                  )}
                  <span className="text-muted-foreground">{d.breakdowns.length} logged</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Modal title={`Breakdowns · ${v.name}`} trigger="View" triggerVariant="outline" triggerSize="sm" className="max-w-2xl">
                  {d.breakdowns.length === 0 ? (
                    <Empty>No breakdowns logged.</Empty>
                  ) : (
                    <ul className="flex flex-col divide-y text-sm">
                      {d.breakdowns.map((b) => (
                        <li key={b.id} className="flex flex-col gap-2 py-3">
                          <div className="flex items-center justify-between gap-2">
                            <span>{b.description}</span>
                            <span className="text-xs text-muted-foreground">{formatDateTime(b.reportedAt)}</span>
                          </div>
                          {b.resolvedAt ? (
                            <span className="text-xs text-muted-foreground">
                              Resolved {formatDateTime(b.resolvedAt)} · repair {formatInr(b.repairCostInr ?? 0)}
                            </span>
                          ) : (
                            <form action={resolveBreakdown} className="flex items-end gap-2">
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
                </Modal>
                <Modal title="Report breakdown" trigger="Report" triggerVariant="outline" triggerSize="sm">
                  <form action={reportBreakdownAction} className="flex flex-col gap-3">
                    <input type="hidden" name="vehicleId" value={v.id} />
                    <F label="What happened?">
                      <Textarea name="description" required placeholder="Won't start, flat battery…" />
                    </F>
                    <p className="text-xs text-muted-foreground">Marks the vehicle as broken down, alerts the contact person and admins, and moves its upcoming lessons to another vehicle.</p>
                    <Button type="submit" variant="destructive" className="self-start">
                      Report breakdown
                    </Button>
                  </form>
                </Modal>
              </div>
            </div>

            {/* Service */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-muted-foreground">Service</span>
                {d.services[0] ? (
                  <div className="flex flex-wrap items-center gap-x-3">
                    <span>Last on {formatYmd(d.services[0].servicedOn)}</span>
                    <span className="text-muted-foreground">
                      {d.services.length} logged · {formatInr(d.services.reduce((s, x) => s + x.costInr, 0))} spent
                    </span>
                  </div>
                ) : (
                  <span className="text-muted-foreground">No services logged</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Modal title={`Service history · ${v.name}`} trigger="View" triggerVariant="outline" triggerSize="sm" className="max-w-2xl">
                  {d.services.length ? (
                    <Table>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th className="text-right">Cost</th>
                          <th className="text-right">Odometer</th>
                          <th>Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {d.services.map((s) => (
                          <tr key={s.id}>
                            <td>{formatYmd(s.servicedOn)}</td>
                            <td className="text-right tabular-nums">{formatInr(s.costInr)}</td>
                            <td className="text-right tabular-nums">{s.odometerKm != null ? `${s.odometerKm} km` : "—"}</td>
                            <td className="text-muted-foreground">{s.notes}</td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  ) : (
                    <Empty>No services logged.</Empty>
                  )}
                </Modal>
                <Modal title="Log service" trigger="Log" triggerSize="sm">
                  <form action={logService} className="grid gap-3 sm:grid-cols-2">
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
                    <F label="Notes" className="sm:col-span-2">
                      <Input name="notes" />
                    </F>
                    <Button type="submit" className="justify-self-start">
                      Log service
                    </Button>
                  </form>
                </Modal>
              </div>
            </div>

            {/* Fuel */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-muted-foreground">Fuel and running cost</span>
                <div className="flex flex-wrap items-center gap-x-3">
                  <span className="font-medium tabular-nums">{d.costPerKm == null ? "—" : `${formatInr(Math.round(d.costPerKm * 100) / 100)} / km`}</span>
                  <span className="text-muted-foreground">
                    {d.fuel[0] ? `Last fill ${formatYmd(d.fuel[0].filledOn)} · ${d.fuel[0].litres} L for ${formatInr(d.fuel[0].costInr)}` : "No fuel logged"}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Modal title={`Fuel log · ${v.name}`} trigger="View" triggerVariant="outline" triggerSize="sm" className="max-w-2xl">
                  {d.fuel.length ? (
                    <Table>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th className="text-right">Litres</th>
                          <th className="text-right">Cost</th>
                          <th className="text-right">Odometer</th>
                        </tr>
                      </thead>
                      <tbody>
                        {d.fuel.map((f) => (
                          <tr key={f.id}>
                            <td>{formatYmd(f.filledOn)}</td>
                            <td className="text-right tabular-nums">{f.litres} L</td>
                            <td className="text-right tabular-nums">{formatInr(f.costInr)}</td>
                            <td className="text-right tabular-nums">{f.odometerKm != null ? `${f.odometerKm} km` : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  ) : (
                    <Empty>No fuel logged.</Empty>
                  )}
                  <p className="text-xs text-muted-foreground">Running cost per km is fuel plus service over the kilometres logged.</p>
                </Modal>
                <Modal title="Log fuel" trigger="Log" triggerSize="sm">
                  <form action={logFuel} className="grid gap-3 sm:grid-cols-2">
                    <input type="hidden" name="vehicleId" value={v.id} />
                    <F label="Date">
                      <Input name="filledOn" type="date" defaultValue={today} required />
                    </F>
                    <F label="Litres">
                      <Input name="litres" type="number" min={0} step="0.01" required />
                    </F>
                    <F label="Cost (INR)">
                      <Input name="costInr" type="number" min={0} required />
                    </F>
                    <F label="Odometer (km)">
                      <Input name="odometerKm" type="number" min={0} />
                    </F>
                    <Button type="submit" className="justify-self-start">
                      Log fuel
                    </Button>
                  </form>
                </Modal>
              </div>
            </div>

            {/* Fines */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-medium text-muted-foreground">Fines</span>
                {d.fines.length ? (
                  <div className="flex flex-wrap items-center gap-x-3">
                    {unpaidFines.length ? (
                      <span className="font-medium text-destructive">{formatInr(unpaidFines.reduce((s, f) => s + f.amountInr, 0))} unpaid</span>
                    ) : (
                      <span className="text-emerald-700 dark:text-emerald-400">✓ All settled</span>
                    )}
                    <span className="text-muted-foreground">{d.fines.length} on record</span>
                  </div>
                ) : (
                  <span className="text-muted-foreground">No fines</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Modal title={`Fines · ${v.name}`} trigger="View" triggerVariant="outline" triggerSize="sm" className="max-w-3xl">
                  {d.fines.length === 0 ? (
                    <Empty>No fines for this vehicle.</Empty>
                  ) : (
                    <Table>
                      <thead>
                        <tr>
                          <th>When</th>
                          <th className="text-right">Amount</th>
                          <th>Reason</th>
                          <th>Driver / learner</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {d.fines.map((f) => (
                          <tr key={f.id}>
                            <td>{formatDateTime(f.occurredAt)}</td>
                            <td className="text-right tabular-nums">{formatInr(f.amountInr)}</td>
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
                </Modal>
                <Modal title="Add fine" trigger="Add" triggerSize="sm">
                  <form action={addFine} className="grid gap-3 sm:grid-cols-2">
                    <input type="hidden" name="vehicleId" value={v.id} />
                    <input type="hidden" name="returnTo" value={back} />
                    <F label="Date and time">
                      <Input name="occurredAt" type="datetime-local" required />
                    </F>
                    <F label="Amount (INR)">
                      <Input name="amountInr" type="number" min={0} required />
                    </F>
                    <F label="Reason" className="sm:col-span-2">
                      <Input name="reason" required />
                    </F>
                    <p className="text-xs text-muted-foreground sm:col-span-2">The fine is traced to the lesson (instructor and learner) running in this vehicle at that time.</p>
                    <Button type="submit" className="justify-self-start">
                      Add and trace
                    </Button>
                  </form>
                </Modal>
              </div>
            </div>
          </div>
        </section>

        <Section title={`Lessons · ${d.upcoming.length} upcoming`}>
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
                    <td><Link className="underline underline-offset-4" href={`/admin/schedule?view=vehicles&date=${ymd(l.startsAt)}&lesson=${l.id}`}>{formatDateTime(l.startsAt)}</Link></td>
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
