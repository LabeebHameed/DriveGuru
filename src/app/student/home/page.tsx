import { Graduation } from "./graduation";
import Link from "next/link";
import { RouteNote } from "@/components/map/route-note";
import { VehiclePortrait } from "@/features/fleet/vehicle-portrait";
import { ArrowRight, MapPin } from "lucide-react";
import { getStudentDashboard } from "@/features/student/queries";
import { homeStatus } from "@/features/student/home-status";
import { getLiveRoute } from "@/features/student/live-route";
import { lessonTime } from "@/features/student/report";
import { enrollmentTerms } from "@/features/student/enrollment-terms";
import { isGuardian, requireRole } from "@/server/auth/session";
import type { MapLine, MapMarker } from "@/components/map/map-view";
import { cn } from "@/lib/utils";
import { BookLesson } from "../book-lesson";
import { Reschedule } from "../reschedule";
import { SignEnrollment } from "../sign-enrollment";
import { CarModel } from "./car-model";
import { LiveMap } from "./live-map";
import { LessonStops } from "./stops";

export const metadata = { title: "My course" };

const REFRESH_MS = 10_000;

export default async function Home() {
  const session = await requireRole("student");
  const { sub } = session;
  const data = await getStudentDashboard(sub);
  if (!data && !isGuardian(session)) return <Graduation studentId={sub} />;
  if (!data) return <p className="panel p-5">No active course. Contact the school to check your enrolment.</p>;
  const { progress, next, pickup, ride } = data;
  const assigned = data.vehicle ?? pickup;
  const live = next ? await getLiveRoute(next) : null;
  const stops = next?.stops ?? null;
  const status = live?.stale && !ride && !pickup
    ? { pill: "Last known vehicle position", chip: "GPS delayed", tone: "warn" as const }
    : homeStatus({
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
    ...(live && live.behind.length >= 2 ? [{ id: "behind", coordinates: live.behind, color: "#086653", width: 5, opacity: 1, dashed: live.estimated }] : []),
    ...(live && live.ahead.length >= 2 ? [{ id: "ahead", coordinates: live.ahead, color: "#17603f", width: 4, opacity: 0.85, dashed: true }] : []),
  ];
  const waiting = live ? live.stopStatus === "pending" || live.stopStatus === "en_route" : false;
  const canReschedule = !!next && !pickup && ride?.lesson !== next.id && next.startsAt > new Date();

  return <div data-student-home="" className={cn("grid items-start gap-4", next && "md:grid-rows-[auto_1fr] md:grid-cols-[minmax(0,1.2fr)_minmax(19rem,1fr)]")}>
    <section aria-label="Next lesson" className={cn("panel", next && "md:col-start-2 md:row-start-1")}>
      <h2 className="panel-heading border-b">{ride ? "Current lesson" : "Next lesson"}</h2>
      {!next ? <p className="px-4 py-3.5">Nothing scheduled.</p> : <>
        <div className="grid gap-4 p-4">
          <div className="min-w-0 flex-1">
            <p className="mt-0.5 text-lg font-semibold tracking-tight">{lessonTime(next.startsAt)} IST</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {next.durationMinutes} min{progress.total !== null && ` · Lesson ${progress.done + (ride?.finished ? 0 : 1)} of ${progress.total}`} · {next.instructor}
            </p>
            {stops?.label && <p className="mt-3 flex items-center gap-2 wrap-anywhere text-sm font-medium"><MapPin size={16} className="shrink-0 text-primary"/> {stops.label}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canReschedule && <Reschedule lesson={next} />}
            <LessonStops key={next.id} id={next.id} stops={stops} locked={!!pickup || ride?.lesson === next.id} />
          </div>
        </div>
        {assigned && data.vehicleType === "car" && <details className="border-t px-4 py-2.5 text-xs">
          <summary className="cursor-pointer py-2 text-sm text-primary">Preview your car · {assigned.model}</summary>
          <div className="vehicle-stage"><VehiclePortrait type="car" name={assigned.model}/></div>
          <details className="mt-2">
            <summary className="cursor-pointer py-2 text-sm">Explore a 3D hatchback</summary>
            <CarModel />
          </details>
        </details>}
      </>}
    </section>

    {next && <LiveMap markers={markers} lines={lines} pill={status.pill} tone={status.tone}
      fitKey={`${live ? "live" : "stops"}:${live?.car ? "car" : "idle"}:${next.id}:${pickupPoint}:${dropPoint}`}
      refreshMs={live || data.vehicle ? REFRESH_MS : null}>
      {(carReg || carName) && <div className="grid gap-3 border-t p-4">
        <div className="flex items-center gap-2.5">
          <div className="vehicle-thumb"><VehiclePortrait type={data.vehicleType} name={carName ?? ""} /></div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold tracking-tight">{carReg ?? carName}</p>
            <p className="wrap-anywhere text-[11px] text-muted-foreground">{[carReg ? carName : null, instructor && `with ${instructor}`].filter(Boolean).join(" · ")}</p>
          </div>
          <span className={cn("flex h-6 shrink-0 items-center rounded-full px-2 text-[10px] font-medium",
            status.tone === "ok" ? "bg-accent-tint text-primary" : status.tone === "warn" ? "bg-warn-tint text-warn" : "bg-muted text-ink-2")}>
            {status.chip}
          </span>
        </div>
        {live && (live.progress !== null || live.distanceKm !== null || live.arrivesAt) && <div className="grid gap-2 rounded-2xl bg-background px-3 py-2.5">
          <div className="flex justify-between text-xs font-medium">
            <span>{live.stale ? "At last update" : waiting ? "On the way to your pickup" : "Route progress"}</span>
            {live.distanceKm !== null && <span className="tabular-nums">{live.distanceKm.toFixed(1)} km direct</span>}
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
      {live && <RouteNote estimated={live.estimated} recordedAt={live.car?.recordedAt} />}
    </LiveMap>}
    <div className={cn("grid min-w-0 gap-4", next && "md:col-start-2")}>
    <SignEnrollment enrollmentId={data.id} courseName={data.courseName} terms={enrollmentTerms(data)}
      signedAt={data.signedAt?.toISOString() ?? null} signedName={data.signedName} guardian={isGuardian(session)} />
    <section className="panel grid gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{data.courseName}</h2>
        {progress.total !== null && <Link href="/student/progress" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary hover:underline">
          Progress <ArrowRight size={16}/>
        </Link>}
      </div>
      <p className="text-sm text-muted-foreground">
        <strong className="text-lg text-foreground">{progress.done}{progress.total !== null && " of " + progress.total}</strong> completed
        {progress.total === null && " · Pay per lesson"} · {data.minutes} min per lesson
      </p>
      {!!progress.total && <progress aria-label="Lessons completed" className="h-2 w-full" max={progress.total} value={progress.done} />}
      <BookLesson enrollmentId={data.id} durationMinutes={data.minutes} priceInr={data.nextBookingPriceInr}
        refresher={data.lessonCount === null} className="w-full" />
    </section>

    {data.upNext.length > 0 && <section aria-label="Coming up" className="panel">
      <h2 className="panel-heading border-b">Coming up</h2>
      <ul className="divide-y">{data.upNext.map(row =>
        <li key={row.id} className="flex items-center gap-3 px-4 py-3 text-sm">
          <div className="min-w-0 flex-1">
            <p className="font-medium">{lessonTime(row.startsAt)} IST</p>
            <p className="text-[11px] text-muted-foreground">{row.instructor} · {row.durationMinutes} min</p>
          </div>
          <Reschedule lesson={row} />
        </li>)}</ul>
    </section>}
    </div>
  </div>;
}
