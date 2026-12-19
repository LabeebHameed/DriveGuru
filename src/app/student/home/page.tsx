import { Reschedule } from "../reschedule";
import Link from "next/link";
import { MapPin, ArrowUpRight } from "lucide-react";
import { getStudentDashboard } from "@/features/student/queries";
import { lessonTime } from "@/features/student/report";
import { requireRole } from "@/server/auth/session";
import { RouteMap } from "./route-map";
import { CarModel } from "./car-model";

export const metadata = { title: "My course" };

export default async function Home() {
  const { sub } = await requireRole("student");
  const data = await getStudentDashboard(sub);
  if (!data) return <p>No active course.</p>;
  const { progress, next } = data;
  const pickup = data.pickup;
  const assigned = data.vehicle ?? pickup;
  const ride = data.ride;
  return <>
    {ride && <section role="status" className="rounded-2xl border bg-card p-4">
      <strong>{ride.finished ? "Lesson completed · Awaiting drop-off" : ride.driving ? "Driving lesson in progress" :
        ride.confirmed ? "Picked up · Waiting to drive" : "Awaiting instructor confirmation"}</strong>
      <p className="text-sm">{ride.model} · {ride.registration}</p>
    </section>}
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
      </div>
      {!next ? <p>Nothing scheduled.</p> : <>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm">
          <p>{lessonTime(next.startsAt)} IST · {next.durationMinutes} min</p>
          {!pickup && ride?.lesson !== next.id && next.startsAt > new Date() && <Reschedule lesson={next} />}
        </div>
        <div className="grid gap-5 sm:grid-cols-[3fr_2fr]">
          {pickup && pickup.route.length >= 2 ? <RouteMap {...pickup} /> :
            <div className="grid min-h-36 place-content-center justify-items-center gap-2 rounded-xl bg-accent-tint p-4 text-center text-sm text-primary">
              <MapPin /> {assigned ? "Check the registration before boarding. Your instructor will send a pickup request." : "Waiting for your instructor to select a vehicle."}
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
    {data.upNext.length > 0 && <section><h2 className="font-semibold">Coming up</h2>
      <ul className="divide-y">{data.upNext.map(row =>
        <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
          <div>{lessonTime(row.startsAt)} IST<div className="text-muted-foreground">{row.instructor} · {row.durationMinutes} min</div></div>
          <Reschedule lesson={row} /></li>)}</ul>
    </section>}
  </>;
}
