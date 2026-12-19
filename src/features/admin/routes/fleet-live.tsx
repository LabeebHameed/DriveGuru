"use client";

import { useEffect, useMemo, useState } from "react";
import { MapView, type MapLine, type MapMarker } from "@/components/map/map-view";
import { Badge } from "@/components/ui/badge";
import { SCHOOL } from "@/server/geo/school";
import { STOP_LABEL, type StopStatus } from "./status";

export type LiveCar = {
  assignmentId: string;
  startedAt: string;
  vehicle: { id: string; name: string; regNumber: string };
  instructor: { id: string; name: string; phone: string | null };
  position: { lat: number; lng: number; speedKmh: number | null; heading: number | null; recordedAt: string } | null;
  trail: { lat: number; lng: number }[];
  currentStop: { lessonId: string; learner: string; stopStatus: StopStatus; startsAt: string; pickupAddress: string | null } | null;
};

const POLL_MS = 10_000;
const ago = (iso: string, now: number) => {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  return s < 60 ? `${s}s ago` : `${Math.round(s / 60)} min ago`;
};
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

/** Every checked-out car on a map, refreshed from /api/admin/fleet/live every 10 seconds. */
export function FleetLive({ initial }: { initial: LiveCar[] }) {
  const [fleet, setFleet] = useState(initial);
  const [now, setNow] = useState(() => Date.now());
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const res = await fetch("/api/admin/fleet/live", { credentials: "same-origin", cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { fleet: LiveCar[] };
        if (!stop) {
          setFleet(data.fleet);
          setFailed(false);
        }
      } catch {
        if (!stop) setFailed(true);
      }
      if (!stop) setNow(Date.now());
    };
    const timer = setInterval(tick, POLL_MS);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, []);

  const markers = useMemo<MapMarker[]>(
    () => [
      { id: "school", lat: SCHOOL.lat, lng: SCHOOL.lng, label: "S", shape: "square" as const, color: "#17603f", title: "School" },
      ...fleet.flatMap((c) =>
        c.position
          ? [{ id: c.assignmentId, lat: c.position.lat, lng: c.position.lng, label: initials(c.instructor.name), shape: "pill" as const, color: "#151515", title: `${c.vehicle.name} · ${c.instructor.name}` }]
          : [],
      ),
    ],
    [fleet],
  );
  const lines = useMemo<MapLine[]>(
    () => fleet.filter((c) => c.trail.length >= 2).map((c) => ({ id: `trail-${c.assignmentId}`, coordinates: c.trail.map((p): [number, number] => [p.lng, p.lat]), color: "#151515", width: 3, dashed: true })),
    [fleet],
  );

  if (fleet.length === 0) {
    return <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">No car is checked out right now. Instructors check a car out by scanning its QR.</p>;
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <MapView serviceArea markers={markers} lines={lines} className="h-96" />
      <ul className="flex flex-col divide-y rounded-2xl text-sm ring-1 ring-foreground/10">
        {fleet.map((c) => (
          <li key={c.assignmentId} className="flex flex-col gap-1 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{c.vehicle.name}</span>
              <span className="text-xs text-muted-foreground">{c.vehicle.regNumber}</span>
            </div>
            <span className="text-muted-foreground">Driving: {c.instructor.name}</span>
            {c.currentStop ? (
              <span className="flex items-center gap-2">
                <Badge variant="secondary">{STOP_LABEL[c.currentStop.stopStatus]}</Badge>
                {c.currentStop.learner}
              </span>
            ) : (
              <span className="text-muted-foreground">No stop under way</span>
            )}
            <span className="text-xs text-muted-foreground">{c.position ? `Last position ${ago(c.position.recordedAt, now)}` : "No position yet"}</span>
          </li>
        ))}
        {failed ? <li className="p-3 text-xs text-destructive">Could not refresh. Retrying every 10 seconds.</li> : null}
      </ul>
    </div>
  );
}
