"use client";

import { useState } from "react";
import { CarFront, Clock, GraduationCap, Users } from "lucide-react";
import { DashboardMap } from "./dashboard-map";

type Vehicle = { id: string; name: string; regNumber: string; status: string };
type MapLesson = { vehicleId: string | null; id: string; time: string; instructor: string; student?: string; minutes: number };
type FilterKey = "all" | "active" | "assigned" | "issues";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "assigned", label: "Upcoming" },
  { key: "active", label: "Available" },
  { key: "issues", label: "Issues" },
];

function isAvailable(status: string) {
  return status === "available" || status === "active" || status === "ready";
}

function statusPillClass(status: string) {
  if (status === "breakdown") return "border-destructive/30 bg-destructive/10 text-destructive";
  if (status === "in_service") return "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400";
  return "border-border bg-secondary text-secondary-foreground";
}

export function DashboardVehicleMap({
  vehicles,
  lessons,
}: {
  vehicles: Vehicle[];
  lessons: MapLesson[];
}) {
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id ?? "");
  const [filter, setFilter] = useState<FilterKey>("all");


  const enriched = vehicles.map((v) => ({ v, lesson: lessons.find(l => l.vehicleId === v.id) }));
  const availableCount = vehicles.filter((v) => isAvailable(v.status)).length;

  const list = enriched.filter(({ v, lesson }) => {
    if (filter === "assigned") return Boolean(lesson);
    if (filter === "active") return isAvailable(v.status);
    if (filter === "issues") return !isAvailable(v.status);
    return true;
  });

  const vehicle = list.find(({v}) => v.id === vehicleId)?.v ?? list[0]?.v;

  return (
    <section aria-label="Fleet and training map" className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Fleet overview
          </h2>
          <p className="text-sm text-muted-foreground">
            {availableCount} of {vehicles.length} vehicles available
          </p>
        </div>

        <div className="inline-flex max-w-full flex-wrap w-fit items-center gap-1 rounded-xl border border-border bg-muted/60 p-1">
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(f.key)}
                className={
                  active
                    ? "rounded-lg bg-background px-2.5 py-2 text-xs font-medium text-foreground shadow-sm transition-colors"
                    : "rounded-lg px-2.5 py-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                }
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      <DashboardMap key={vehicle?.id} vehicleName={vehicle ? `${vehicle.name} · ${vehicle.regNumber}` : undefined} />

      {list.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card/50 px-6 py-8 text-center text-sm text-muted-foreground">
          No vehicles match this filter.
        </div>
      ) : (
        <div className="max-h-80 divide-y divide-border/70 overflow-auto rounded-xl border border-border/80 bg-card">
          {list.map(({ v, lesson }) => {
            const isSelected = v.id === vehicle?.id;
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setVehicleId(v.id)}
                className={
                  isSelected
                    ? "flex w-full flex-col gap-2 bg-secondary/70 px-4 py-3 text-left transition-colors"
                    : "flex w-full flex-col gap-2 px-4 py-3 text-left transition-colors hover:bg-muted/40 "
                }
              >
                <div className="flex min-w-0 items-center gap-3">
                  <CarFront
                    className={isSelected ? "size-4 shrink-0 text-primary" : "size-4 shrink-0 text-muted-foreground"}
                    strokeWidth={1.75}
                  />
                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="truncate text-sm font-medium text-foreground">{v.name}</span>
                    <span className="font-mono text-xs text-muted-foreground">{v.regNumber}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  {lesson ? (
                    <>
                      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                        <GraduationCap className="size-3.5 shrink-0" />
                        <span className="text-foreground">{lesson.instructor}</span>
                      </span>
                      {lesson.student && (
                        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                          <Users className="size-3.5 shrink-0" />
                          <span className="text-foreground">{lesson.student}</span>
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 tabular-nums text-muted-foreground">
                        <Clock className="size-3.5 shrink-0" />
                        {lesson.time} · {lesson.minutes}m
                      </span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">Not in the next six lessons</span>
                  )}
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${statusPillClass(v.status)}`}
                  >
                    {v.status.replaceAll("_", " ")}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
