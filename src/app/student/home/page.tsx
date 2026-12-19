import Link from "next/link";
import { Car } from "lucide-react";
import { getStudentDashboard } from "@/features/student/queries";
import { homeStatus } from "@/features/student/home-status";
import { getLiveRoute } from "@/features/student/live-route";
import { lessonTime } from "@/features/student/report";
import { requireRole } from "@/server/auth/session";
import type { MapLine, MapMarker } from "@/components/map/map-view";
import { cn } from "@/lib/utils";
import { Reschedule } from "../reschedule";
import { CarModel } from "./car-model";
import { LiveMap } from "./live-map";
import { LessonStops } from "./stops";

export const metadata = { title: "My course" };

const REFRESH_MS = 10_000;

export default async function Home() {
  const { sub } = await requireRole("student");
  const data = await getStudentDashboard(sub);
  if (!data) return <p>No active course.</p>;
  const { progress, next, pickup, ride } = data;
  const assigned = data.vehicle ?? pickup;
  const live = next ? await getLiveRoute(next) : null;
  const stops = next?.stops ?? null;
  const status = homeStatus({
    ride, arrived: !!pickup, hasStops: !!stops,
    live: live && { carName: live.carName, hasPosition: !!live.car },
  });

  const carReg = live?.carReg ?? ride?.registration ?? assigned?.registration;
  const carName = live?.carName ?? ride?.model ?? assigned?.model;
  const instructor = live?.instructor ?? next?.instructor;

  const pickupPoint = live?.pickup ?? stops?.pickup ?? null;
  const dropPoint = stops && (!pickupPoint || stops.drop[0] !== stops.pickup[0] || stops.drop[1] !== stops.pickup[1]) ? stops.drop : null;
  const markers: MapMarker[] = [
    ...(pickupPoint ? [{ id: "pickup", lng: pickupPoint[0], lat: pickupPoint[1], shape: "pill" as const, label: "Pickup", color: "#17603f" }] : []),
    ...(dropPoint ? [{ id: "drop", lng: dropPoint[0], lat: dropPoint[1], shape: "pill" as const, label: "Drop-off", color: "#151515" }] : []),
    ...(live?.car ? [{ id: "car", lat: live.car.lat, lng: live.car.lng, shape: "car" as const, heading: live.car.heading ?? 0, title: carName ?? "Your car" }] : []),
  ];
  const lines: MapLine[] = [
    ...(live && live.behind.length >= 2 ? [{ id: "behind", coordinates: live.behind, color: "#17603f", width: 4, opacity: 1 }] : []),
    ...(live && live.ahead.length >= 2 ? [{ id: "ahead", coordinates: live.ahead, color: "#17603f", width: 4, opacity: 0.55, dashed: true }] : []),
  ];
  const waiting = live ? live.stopStatus === "pending" || live.stopStatus === "en_route" : false;
  const canReschedule = !!next && !pickup && ride?.lesson !== next.id && next.startsAt > new Date();

  return <>
    {next && <LiveMap markers={markers} lines={lines} pill={status.pill} tone={status.tone}
      fitKey={`${live ? "live" : "stops"}:${live?.car ? "car" : "idle"}:${markers.length}`}
      refreshMs={live?.car ? REFRESH_MS : null}>
      {(carReg || carName) && <div className="absolute inset-x-2.5 bottom-2.5 grid gap-2.5 rounded-[22px] bg-card p-3.5 shadow-[0_12px_30px_-12px_rgb(0_0_0/0.25)]">
        <div className="flex items-center gap-2.5">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted"><Car size={22} aria-hidden="true" /></div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold tracking-tight">{carReg ?? carName}</p>
            <p className="truncate text-[11px] text-muted-foreground">{[carReg ? carName : null, instructor && `with ${instructor}`].filter(Boolean).join(" · ")}</p>
          </div>
          <span className={cn("flex h-5 shrink-0 items-center rounded-full px-2 text-[10px] font-medium",
            status.tone === "ok" ? "bg-accent-tint text-primary" : status.tone === "warn" ? "bg-warn-tint text-warn" : "bg-muted text-ink-2")}>
            {status.chip}
          </span>
        </div>
        {live && (live.progress !== null || live.distanceKm !== null || live.arrivesAt) && <div className="grid gap-2 rounded-2xl bg-background px-3 py-2.5">
          <div className="flex justify-between text-xs font-medium">
            <span>{waiting ? "On the way to your pickup" : "Route progress"}</span>
            {live.distanceKm !== null && <span className="tabular-nums">{live.distanceKm.toFixed(1)} km</span>}
          </div>
          {live.progress !== null && <div role="progressbar" aria-label="Route progress" aria-valuemin={0} aria-valuemax={100}
            aria-valuenow={Math.round(live.progress * 100)} className="h-[5px] overflow-hidden rounded-full bg-border">
            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round(live.progress * 100)}%` }} />
          </div>}
          {(live.arrivesAt || live.minutes !== null) && <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>{live.arrivesAt ? `Arrives ~${live.arrivesAt}` : ""}</span>
            {live.minutes !== null && <span className="tabular-nums">{live.minutes} min</span>}
          </div>}
        </div>}
      </div>}
    </LiveMap>}

    <section data-student-home="" aria-label="Next lesson" className="rounded-[22px] border bg-card">
      {!next ? <p className="px-4 py-3.5">Nothing scheduled.</p> : <>
        <div className="flex items-center gap-3 px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-muted-foreground">Next lesson</p>
            <p className="mt-0.5 text-[15px] font-semibold tracking-tight">{lessonTime(next.startsAt)} IST</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {next.durationMinutes} min{progress.total !== null && ` · Lesson ${progress.done + 1} of ${progress.total}`} · {next.instructor}
            </p>
            {stops?.label && <p className="mt-0.5 truncate text-[11px] text-muted-foreground">Pickup · {stops.label}</p>}
          </div>
          <div className="flex shrink-0 flex-col items-stretch gap-1.5">
            {canReschedule && <Reschedule lesson={next} />}
            <LessonStops key={next.id} id={next.id} stops={stops} locked={!!pickup || ride?.lesson === next.id} />
          </div>
        </div>
        {assigned && data.vehicleType === "car" && <details className="border-t px-4 py-2.5 text-xs">
          <summary className="cursor-pointer text-muted-foreground">Preview your car · {assigned.model}</summary>
          <div className="mt-2"><CarModel /></div>
        </details>}
      </>}
    </section>

    {data.lessonCount === null ? <section className="grid gap-3 rounded-3xl bg-primary p-4 text-primary-foreground">
      <p className="text-xs opacity-80">Pay per lesson</p>
      <h1 className="text-2xl font-semibold tracking-tight">{data.courseName}</h1>
      <p className="text-[13px] opacity-80">{data.minutes} minutes per session · {progress.done} completed</p>
    </section> : <Link href="/student/progress" className="grid gap-3 rounded-3xl bg-primary p-4 text-primary-foreground">
      <div className="flex items-center justify-between">
        <h1 className="text-xs opacity-80">{data.courseName}</h1>
        <span className="flex h-[26px] items-center rounded-full bg-white/15 px-2.5 text-[11px]">Progress →</span>
      </div>
      <p className="flex items-baseline gap-1.5">
        <span className="text-3xl font-semibold tracking-tight tabular-nums">{progress.done}</span>
        <span className="text-[13px] opacity-80">of {progress.total} lessons done</span>
      </p>
      {progress.total! > 0 && <div className="h-1.5 overflow-hidden rounded-full bg-white/20">
        <div className="h-full rounded-full bg-white" style={{ width: `${Math.min(100, Math.round(progress.done / progress.total! * 100))}%` }} />
      </div>}
    </Link>}

    {data.upNext.length > 0 && <section aria-label="Coming up" className="grid gap-2">
      <h2 className="px-1 pt-1 text-sm font-semibold">Coming up</h2>
      <ul className="grid gap-2">{data.upNext.map(row =>
        <li key={row.id} className="flex items-center gap-3 rounded-[20px] border bg-card px-4 py-3 text-[13px]">
          <div className="min-w-0 flex-1">
            <p className="font-medium">{lessonTime(row.startsAt)} IST</p>
            <p className="text-[11px] text-muted-foreground">{row.instructor} · {row.durationMinutes} min</p>
          </div>
          <Reschedule lesson={row} />
        </li>)}</ul>
    </section>}
  </>;
}
