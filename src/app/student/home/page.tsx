import { Refresh, VehicleScan } from "@/features/fleet/controls";
import { Arrival } from "../arrival";
import Link from "next/link";
import { MapPin, ArrowUpRight } from "lucide-react";
import { getStudentDashboard } from "@/features/student/queries";
import { lessonTime } from "@/features/student/report";
import { requireRole } from "@/server/auth/session";
import { getDemoPickup } from "@/features/student/demo";
import { StickerSamples } from "./sticker-samples";

import { RouteMap } from "./route-map";
import { CarModel } from "./car-model";

export const metadata = { title: "My course" };

export default async function Home() {
  const { sub } = await requireRole("student");
  const data = await getStudentDashboard(sub);
  if (!data) return <p>No active course.</p>;
  const { progress, next } = data;
  const demo = !data.vehicle && !data.ride && !data.pickup && next ? await getDemoPickup(data.vehicleType) : null;
  const pickup = data.pickup ?? demo;
  const assigned = data.vehicle ?? pickup;
  const ride = data.ride;
  return <>
    <Refresh />
    {!ride && <Arrival key={data.vehicle?.vehicleId ?? "demo"} allowDemo={!!demo} />}
    {ride ? <section role="status" className="rounded-2xl border bg-card p-4">
      <strong>{ride.finished ? "Lesson completed · Awaiting drop-off" : ride.driving ? "Driving lesson in progress" :
        ride.confirmed ? "Picked up · Waiting to drive" : "Awaiting instructor confirmation"}</strong>
      <p className="text-sm">{ride.model} · {ride.registration}</p>
    </section> : data.vehicle && !data.pickup && <VehicleScan student/>}
    <Link href="/student/progress" className="relative grid gap-2 rounded-3xl bg-primary p-6 text-primary-foreground">
      <ArrowUpRight className="absolute top-5 right-5" />
      <p className="text-xs font-medium tracking-widest uppercase">Enrolled course</p>
      <h1 className="text-3xl font-semibold tracking-tight">{data.courseName}</h1>
      <p>{progress.total ?? "Pay per lesson"}{progress.total !== null && " lessons"} · {data.minutes} min each</p>
      <p className="mt-3 border-t border-white/25 pt-3 text-sm">{progress.done} completed {progress.left !== null && `· ${progress.left} remaining`} · View progress</p>
    </Link>
    <section className="rounded-3xl bg-card p-5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Next lesson</h2>
        {next && demo && <span className="rounded-full bg-warn-tint px-3 py-1 text-xs font-medium text-warn">Demo pickup</span>}
      </div>
      {!next ? <p>Nothing scheduled.</p> : <>
        <p className="mb-4 text-sm">{lessonTime(next.startsAt)} IST · {next.durationMinutes} min</p>
        <div className="grid gap-5 sm:grid-cols-[3fr_2fr]">
          {pickup && pickup.route.length >= 2 ? <RouteMap {...pickup} /> :
            <div className="grid min-h-36 place-content-center justify-items-center gap-2 rounded-xl bg-accent-tint p-4 text-center text-sm text-primary">
              <MapPin /> Waiting for your instructor to share the pickup route.
            </div>}
          <div className="flex flex-col justify-center gap-3">
            {assigned && data.vehicleType === "car" && <CarModel />}
            <dl className="grid divide-y">
            {[["Vehicle number", assigned?.registration], ["Model", assigned?.model], ["Instructor", next.instructor]].map(([key,value]) =>
              <div key={key} className="py-2"><dt className="text-xs text-muted-foreground">{key}</dt>
                <dd className="font-medium">{value ?? "Pending"}</dd></div>)}
            </dl>
          </div>
        </div>
      </>}
    </section>
    {demo && <StickerSamples pickup={demo} />}
    {data.upNext.length > 0 && <section><h2 className="font-semibold">Coming up</h2>
      <ul className="divide-y">{data.upNext.map(row =>
        <li key={row.id} className="flex justify-between py-3 text-sm">{lessonTime(row.startsAt)} <span>{row.instructor}</span></li>)}</ul>
    </section>}
  </>;
}
