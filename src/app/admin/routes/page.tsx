import Link from "next/link";
import { asc } from "drizzle-orm";
import { ArrowDownIcon, ArrowUpIcon, CarIcon, TriangleAlertIcon } from "lucide-react";
import { AdminShell } from "@/components/shell/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { getDb } from "@/db/client";
import { vehicles } from "@/db/schema";
import { F, first, Notice } from "@/features/admin/fleet/ui";
import { moveStopAction, replanAction, resetOrderAction, setRouteCarAction, setRouteInstructorAction } from "@/features/admin/routes/actions";
import { FleetLive, type LiveCar } from "@/features/admin/routes/fleet-live";
import { RouteMap } from "@/features/admin/routes/route-map";
import { SHIFT_LABEL, STOP_LABEL } from "@/features/admin/routes/status";
import { Empty, Section, Select } from "@/features/admin/ui";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { actualDriveMinutes } from "@/server/routing/route";
import { requireRole } from "@/server/auth/session";
import { fleetLive } from "@/server/routing/fleet";
import { loadMovedRoutes, loadNeedsRebooking, loadRoutes, loadScooterClasses } from "@/server/routing/routes";
import { notRunningReason } from "@/server/routing/running";
import { ymd } from "@/server/scheduling/rules";
import { parseYmd } from "@/server/scheduling/slot-grid";

export const metadata = { title: "Routes" };
export const dynamic = "force-dynamic";

const stopVariant = { pending: "outline", en_route: "default", boarded: "secondary", driving: "default", driven: "secondary", done: "secondary", skipped: "destructive" } as const;
const mins = (n: number) => `${Math.round(n)} min`;

export default async function RoutesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("admin");
  const q = await searchParams;
  const today = new Date(new Date().setHours(0, 0, 0, 0));
  const day = (first(q.date) ? parseYmd(first(q.date)!) : null) ?? today;
  const key = ymd(day);
  const isToday = key === ymd(today);
  const shift = (n: number) => {
    const d = new Date(day);
    d.setDate(d.getDate() + n);
    return `/admin/routes?date=${ymd(d)}`;
  };

  const db = await getDb();
  const [routes, live, fleet, moved, rebook, scooters] = await Promise.all([
    loadRoutes(day),
    isToday ? fleetLive() : Promise.resolve([]),
    db.select().from(vehicles).orderBy(asc(vehicles.name)),
    loadMovedRoutes(day),
    loadNeedsRebooking(),
    loadScooterClasses(day),
  ]);
  // Only running cars are offered for a route: no scooters, nothing broken, in service, retired or with expired papers.
  const cars = fleet.filter((v) => v.type === "car" && notRunningReason(v, key) === null);
  const liveCars = JSON.parse(JSON.stringify(live)) as LiveCar[];

  const nav = (href: string, label: string) => (
    <Link href={href} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
      {label}
    </Link>
  );

  return (
    <AdminShell title="Routes" actions={<>{nav(shift(-1), "Previous")}{nav("/admin/routes", "Today")}{nav(shift(1), "Next")}</>}>
      <div className="flex flex-col gap-8">
        <Notice error={first(q.error)} />
        <h2 className="text-lg font-medium">{formatDate(day)}</h2>

        {isToday ? (
          <Section title={`Live fleet · ${liveCars.length} car${liveCars.length === 1 ? "" : "s"} out`}>
            <FleetLive initial={liveCars} />
          </Section>
        ) : null}

        <Section title={`Routes · ${routes.length}`}>
          {routes.length === 0 ? (
            <Empty>No routes on this day.</Empty>
          ) : (
            <div className="flex flex-col gap-6">
              {routes.map((r) => {
                const ordered = r.stops.some((s) => s.routeOrder !== null);
                const pinned = r.stops.filter((s) => s.pickupLat !== null && s.pickupLng !== null);
                return (
                  <article key={r.key} className="flex flex-col gap-4 rounded-2xl p-5 ring-1 ring-foreground/10">
                    <header className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex flex-col gap-1">
                        <h3 className="text-sm font-medium">
                          {r.car?.name ?? "No car"} · {SHIFT_LABEL[r.shift]}
                        </h3>
                        <p className="text-xs text-muted-foreground">{r.instructor ? `Instructor: ${r.instructor.name}` : "No instructor yet: whoever scans the car QR takes it"}</p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <CarIcon className="size-3.5" />
                          {r.car ? `${r.car.name} (${r.car.regNumber})` : "No car planned"}
                          {r.car?.source === "assignment" ? <Badge>Out now</Badge> : r.car ? <Badge variant="outline">{r.status === "finished" ? "Finished" : "Planned"}</Badge> : null}
                          {r.warnings.length ? <Badge variant="destructive">{r.warnings.length} warning{r.warnings.length === 1 ? "" : "s"}</Badge> : null}
                        </div>
                        {r.departAt && r.returnAt ? (
                          <p className="text-xs text-muted-foreground">
                            Leaves school {formatTime(r.departAt)} · Back {formatTime(r.returnAt)}
                          </p>
                        ) : null}
                      </div>
                      <form action={setRouteCarAction} className="flex items-end gap-2">
                        <input type="hidden" name="date" value={key} />
                        <input type="hidden" name="routeId" value={r.routeId} />
                        <F label="Car">
                          <Select name="vehicleId" defaultValue={cars.some((c) => c.id === r.car?.id) ? r.car!.id : ""} className="w-56">
                            {cars.some((c) => c.id === r.car?.id) ? null : <option value="">Choose a running car</option>}
                            {cars.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name} ({c.regNumber})
                              </option>
                            ))}
                          </Select>
                        </F>
                        <Button type="submit" size="sm" variant="outline">
                          Change car
                        </Button>
                      </form>
                    </header>

                    {r.warnings.length ? (
                      <ul className="flex flex-col gap-1 rounded-2xl bg-destructive/5 p-3 text-sm text-destructive">
                        {r.warnings.map((w, i) => (
                          <li key={`${w.kind}-${w.lessonId}-${i}`} className="flex items-start gap-2">
                            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
                            <span className="flex-1">{w.message}</span>
                            {w.kind === "vehicle_not_running" && r.car ? <ReplanButton vehicleId={r.car.id} date={key} /> : null}
                            {w.kind === "planned_instructor_on_leave" ? (
                              <form action={setRouteInstructorAction} className="flex items-center gap-2 text-foreground">
                                <input type="hidden" name="date" value={key} />
                                <input type="hidden" name="routeId" value={r.routeId} />
                                <Select name="instructorId" defaultValue="" required className="w-44" aria-label="Instructor for this route">
                                  <option value="" disabled>
                                    {r.freeInstructors.length ? "Pick an instructor" : "No one is free"}
                                  </option>
                                  {r.freeInstructors.map((i) => (
                                    <option key={i.id} value={i.id}>
                                      {i.name}
                                    </option>
                                  ))}
                                </Select>
                                <Button type="submit" size="sm" variant="outline" disabled={!r.freeInstructors.length}>
                                  Assign
                                </Button>
                              </form>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : null}

                    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
                      <div className="flex flex-col gap-2">
                        <RouteMap
                          stops={pinned.map((s) => ({ id: s.id, order: r.stops.indexOf(s) + 1, lat: s.pickupLat!, lng: s.pickupLng!, status: s.stopStatus, title: s.studentName }))}
                          path={r.path}
                          estimated={r.estimated}
                          car={r.position && r.car ? { lat: r.position.lat, lng: r.position.lng, label: r.car.name.replace(/\D+/g, "") || "C", title: `${r.car.name} · ${r.instructor?.name ?? ""}` } : null}
                        />
                        {r.estimated ? <p className="text-xs text-muted-foreground">Road times are estimates (the routing service was not reachable). The dashed line is straight.</p> : null}
                      </div>

                      <div className="flex flex-col gap-3">
                        <Phase title="1. Pickups" note={r.departAt ? `Leave school ${formatTime(r.departAt)}` : undefined}>
                          {r.pickupOrder.map((i, n) => {
                            const s = r.stops[i]!;
                            const leg = r.pickupLegs[i];
                            return (
                              <PhaseRow key={s.id} n={n + 1} name={s.studentName} detail={`${s.pickupAddress ?? "No pickup address"}${leg ? ` · ${mins(leg.durationMin)}${leg.estimated ? " (est.)" : ""}` : ""}`}>
                                <Badge variant={stopVariant[s.stopStatus]}>{STOP_LABEL[s.stopStatus]}</Badge>
                              </PhaseRow>
                            );
                          })}
                        </Phase>

                        <Phase title="2. Turns at the wheel" note="Drive minutes: planned / actual">
                          {r.stops.map((s, i) => {
                            const mine = r.warnings.filter((w) => w.lessonId === s.id);
                            const actual = actualDriveMinutes(s);
                            return (
                              <PhaseRow
                                key={s.id}
                                n={i + 1}
                                name={`${formatTime(s.startsAt)} ${s.studentName}`}
                                detail={`${s.durationMinutes} / ${actual ?? "-"} min`}
                                warnings={mine.map((w) => ({ kind: w.kind, message: w.message }))}
                                actions={
                                  <div className="flex shrink-0 flex-col gap-0.5">
                                    {(["up", "down"] as const).map((dir) => (
                                      <form key={dir} action={moveStopAction}>
                                        <input type="hidden" name="lessonId" value={s.id} />
                                        <input type="hidden" name="date" value={key} />
                                        <input type="hidden" name="direction" value={dir} />
                                        <Button type="submit" size="icon-xs" variant="ghost" aria-label={dir === "up" ? "Move up" : "Move down"} disabled={dir === "up" ? i === 0 : i === r.stops.length - 1}>
                                          {dir === "up" ? <ArrowUpIcon /> : <ArrowDownIcon />}
                                        </Button>
                                      </form>
                                    ))}
                                  </div>
                                }
                              >
                                {s.status !== "scheduled" ? <Badge variant="outline">{s.status.replace("_", " ")}</Badge> : null}
                              </PhaseRow>
                            );
                          })}
                        </Phase>

                        <Phase title="3. Drops" note={r.returnAt ? `Back at school ${formatTime(r.returnAt)}` : undefined}>
                          {r.dropOrder.map((i, n) => {
                            const s = r.stops[i]!;
                            const leg = r.dropLegs[i];
                            return (
                              <PhaseRow key={s.id} n={n + 1} name={s.studentName} detail={`${s.pickupAddress ?? "No address"}${leg ? ` · ${mins(leg.durationMin)}` : ""}`}>
                                {s.stopStatus === "done" ? <Badge variant="secondary">Home</Badge> : null}
                              </PhaseRow>
                            );
                          })}
                        </Phase>
                      </div>
                    </div>

                    {ordered ? (
                      <form action={resetOrderAction} className="flex items-center gap-3 text-xs text-muted-foreground">
                        <input type="hidden" name="date" value={key} />
                        <input type="hidden" name="routeId" value={r.routeId} />
                        The order was set by hand.
                        <Button type="submit" size="xs" variant="outline">
                          Order by time again
                        </Button>
                      </form>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </Section>

        {rebook.length ? (
          <Section title={`Needs a new slot · ${rebook.length}`}>
            <p className="text-sm text-muted-foreground">Their vehicle stopped running and nothing else could take them. Book a new time for each learner.</p>
            <ul className="mt-3 flex flex-col divide-y rounded-2xl ring-1 ring-foreground/10">
              {rebook.map((l) => (
                <li key={l.lessonId} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                  <span className="font-medium">{l.learner}</span>
                  <span className="text-muted-foreground">
                    {formatDate(l.startsAt)} {formatTime(l.startsAt)}
                    {l.instructorName ? ` · ${l.instructorName}` : ""}
                  </span>
                  <Link href="/admin/schedule" className={cn(buttonVariants({ variant: "outline", size: "xs" }))}>
                    Open schedule
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {moved.length ? (
          <Section title={`Moved · ${moved.length}`}>
            <div className="flex flex-col gap-3">
              {moved.map((m) => (
                <div key={m.route.id} className="rounded-2xl p-4 ring-1 ring-foreground/10">
                  <h4 className="text-sm font-medium">
                    {m.carName} ({m.carReg}) · {SHIFT_LABEL[m.route.shift]} <Badge variant="secondary">Cancelled</Badge>
                  </h4>
                  <ul className="mt-2 flex flex-col gap-1 text-sm">
                    {m.lessons.length === 0 ? <li className="text-muted-foreground">No learners were on it.</li> : null}
                    {m.lessons.map((l) => (
                      <li key={l.lessonId} className="flex flex-wrap gap-2">
                        <span className="font-medium">{l.learner}</span>
                        <span className="text-muted-foreground">
                          {l.needsRebooking ? "needs a new slot" : `now ${l.carName} (${l.carReg}) at ${formatTime(l.startsAt)}${l.instructorName ? ` with ${l.instructorName}` : ""}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Section>
        ) : null}

        <Section title="Scooter classes at school">
          {scooters.length === 0 ? (
            <Empty>No scooter classes on this day.</Empty>
          ) : (
            <div className="flex flex-col gap-3">
              {scooters.map((g) => (
                <div key={`${g.shift}-${g.vehicle?.id ?? "none"}`} className="rounded-2xl p-4 ring-1 ring-foreground/10">
                  <header className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-medium">
                      {g.vehicle ? `${g.vehicle.name} (${g.vehicle.regNumber})` : "No scooter assigned"} · {SHIFT_LABEL[g.shift]}
                    </h4>
                    {g.vehicle && !g.vehicle.running ? (
                      <div className="flex items-center gap-2 text-sm text-destructive">
                        <TriangleAlertIcon className="size-4" />
                        {g.vehicle.name} is not running ({g.vehicle.reason}).
                        <ReplanButton vehicleId={g.vehicle.id} date={key} />
                      </div>
                    ) : null}
                    {!g.vehicle ? <span className="text-sm text-destructive">These learners are waiting for a scooter.</span> : null}
                  </header>
                  <ul className="mt-2 flex flex-col divide-y text-sm">
                    {g.classes.map((c) => (
                      <li key={c.lessonId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <span>
                          <span className="font-medium">{formatTime(c.startsAt)}</span> {c.learner}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {c.durationMinutes} min{c.instructorName ? ` · ${c.instructorName}` : ""}
                          {c.status !== "scheduled" ? ` · ${c.status.replace("_", " ")}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </Section>
      </div>
    </AdminShell>
  );
}

function ReplanButton({ vehicleId, date }: { vehicleId: string; date: string }) {
  return (
    <form action={replanAction}>
      <input type="hidden" name="vehicleId" value={vehicleId} />
      <input type="hidden" name="date" value={date} />
      <Button type="submit" size="xs" variant="outline">
        Re-plan
      </Button>
    </form>
  );
}

function Phase({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl ring-1 ring-foreground/10">
      <header className="flex items-center justify-between gap-2 px-3 pt-3 text-xs">
        <h4 className="font-medium">{title}</h4>
        {note ? <span className="text-muted-foreground">{note}</span> : null}
      </header>
      <ol className="flex flex-col divide-y">{children}</ol>
    </section>
  );
}

function PhaseRow({
  n,
  name,
  detail,
  warnings = [],
  actions,
  children,
}: {
  n: number;
  name: string;
  detail: string;
  warnings?: { kind: string; message: string }[];
  actions?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex items-start gap-3 p-3 text-sm">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium tabular-nums">{n}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{name}</span>
          {children}
        </div>
        <span className="truncate text-xs text-muted-foreground" title={detail}>
          {detail}
        </span>
        {warnings.map((w, i) => (
          <span key={`${w.kind}-${i}`} className="text-xs text-destructive">
            {w.message}
          </span>
        ))}
      </div>
      {actions}
    </li>
  );
}
