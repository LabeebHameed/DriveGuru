import Link from "next/link";
import { MapPin, ArrowUpRight } from "lucide-react";
import { getStudentDashboard } from "@/features/student/queries";
import { lessonTime } from "@/features/student/report";
import { requireRole } from "@/server/auth/session";
import type { Pickup } from "@/features/student/check-in";

import { RouteMap } from "./route-map";
import { CarModel } from "./car-model";

export const metadata = { title: "My course" };

const demoPickup: Pickup = {
  label: "Shaniwar Wada · Main gate",
  model: "Maruti Swift",
  registration: "KA01CD5678",
  route: [
    [73.8528, 18.5196], [73.8532, 18.51975], [73.8537, 18.5201],
    [73.8542, 18.52065], [73.85465, 18.5209], [73.8552, 18.52105],
    [73.8559, 18.52106], [73.85595, 18.52072],
  ],
};

export default async function Home() {
  const { sub } = await requireRole("student");
  const data = await getStudentDashboard(sub);
  if (!data) return <p>No active course.</p>;
  const { progress, next } = data;
  const demo = !data.pickup && process.env.NODE_ENV === "development" && data.vehicleType === "car";
  const pickup = data.pickup ?? (demo ? demoPickup : undefined);
  return <>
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
          {pickup ? <RouteMap {...pickup} /> :
            <div className="grid min-h-36 place-content-center justify-items-center gap-2 rounded-xl bg-accent-tint p-4 text-center text-sm text-primary">
              <MapPin /> Waiting for your instructor to share the pickup route.
            </div>}
          <div className="flex flex-col justify-center gap-3">
            {pickup && data.vehicleType === "car" && <CarModel />}
            <dl className="grid divide-y">
            {[["Vehicle number", pickup?.registration], ["Model", pickup?.model], ["Instructor", next.instructor]].map(([key,value]) =>
              <div key={key} className="py-2"><dt className="text-xs text-muted-foreground">{key}</dt>
                <dd className="font-medium">{value ?? "Pending"}</dd></div>)}
            </dl>
          </div>
        </div>
      </>}
    </section>
    {data.upNext.length > 0 && <section><h2 className="font-semibold">Coming up</h2>
      <ul className="divide-y">{data.upNext.map(row =>
        <li key={row.id} className="flex justify-between py-3 text-sm">{lessonTime(row.startsAt)} <span>{row.instructor}</span></li>)}</ul>
    </section>}
  </>;
}
