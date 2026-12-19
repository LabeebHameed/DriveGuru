"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarClock } from "lucide-react";
import { DashboardMap } from "./dashboard-map";

type Vehicle = { id: string; name: string; regNumber: string; status: "available" | "in_service" | "breakdown" | "retired" };
type MapLesson = { vehicleId: string | null; time: string; instructor: string; student: string; minutes: number };
type Filter = "all" | "assigned" | "available" | "issues";

const statusLabel: Record<Vehicle["status"], string> = {
  available: "Available",
  in_service: "In service",
  breakdown: "Broken down",
  retired: "Retired",
};

export function DashboardVehicleMap({ vehicles, lessons }: { vehicles: Vehicle[]; lessons: MapLesson[] }) {
  const fieldId = useId();
  const [vehicleId, setVehicleId] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const availableCount = vehicles.filter(v => v.status === "available").length;
  const options = vehicles.filter(v => {
    if (filter === "assigned") return lessons.some(lesson => lesson.vehicleId === v.id);
    if (filter === "available") return v.status === "available";
    if (filter === "issues") return v.status !== "available";
    return true;
  });
  const vehicle = options.find(v => v.id === vehicleId) ?? options[0];
  const lesson = vehicle && lessons.find(item => item.vehicleId === vehicle.id);

  return (
    <section aria-labelledby="fleet-map-title" className="min-w-0 overflow-hidden rounded-xl border bg-card">
      <div className="fleet-map-toolbar">
        <div className="min-w-0">
          <h2 id="fleet-map-title" className="admin-section-title">Training map</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{availableCount} of {vehicles.length} vehicles available</p>
        </div>
        <Link href="/admin/vehicles" className="fleet-map-link inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-primary hover:underline">
          Fleet <ArrowUpRight aria-hidden size={15}/>
        </Link>
        <div className="fleet-map-filters">
          <label className="sr-only" htmlFor={`${fieldId}-filter`}>Filter fleet</label>
          <select id={`${fieldId}-filter`} value={filter} onChange={event => setFilter(event.currentTarget.value as Filter)}>
            <option value="all">All vehicles</option>
            <option value="assigned">Upcoming lessons</option>
            <option value="available">Available</option>
            <option value="issues">Issues</option>
          </select>
          <label className="sr-only" htmlFor={`${fieldId}-vehicle`}>Vehicle</label>
          <select id={`${fieldId}-vehicle`} value={vehicle?.id ?? ""} disabled={!vehicle} onChange={event => setVehicleId(event.currentTarget.value)}>
            {!vehicle && <option value="">No matching vehicles</option>}
            {options.map(v => <option key={v.id} value={v.id}>{v.name} · {v.regNumber}</option>)}
          </select>
        </div>
      </div>
      <DashboardMap vehicleName={vehicle?.name}/>
      {vehicle && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-t bg-muted/40 px-4 py-2.5 text-sm" aria-live="polite">
          <div className="flex min-w-0 items-start gap-2.5">
            <CalendarClock aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground"/>
            <div className="min-w-0">
              <p className="font-medium">{lesson ? lesson.time : "No lesson in the upcoming list"}</p>
              {lesson && <p className="mt-0.5 text-xs wrap-anywhere text-muted-foreground">{lesson.student} with {lesson.instructor} · {lesson.minutes} min</p>}
            </div>
          </div>
          <span className={vehicle.status === "breakdown" ? "admin-urgent rounded-md px-2 py-1 text-xs font-medium" : "rounded-md bg-card px-2 py-1 text-xs font-medium"}>
            {statusLabel[vehicle.status]}
          </span>
        </div>
      )}
    </section>
  );
}
