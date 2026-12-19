import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ChevronLeft } from "lucide-react";
import { z } from "zod";
import { getDb } from "@/db/client";
import { users, vehicles } from "@/db/schema";
import { requireRole } from "@/server/auth/session";
import { VehicleSummary } from "@/features/fleet/vehicle-summary";
import { ReportForm } from "@/features/fleet/forms";
import { History } from "@/features/fleet/history";
import { paperStatus } from "@/features/instructor/papers";
import { schoolDay } from "@/features/student/report";
import { Header } from "../header";
import { DrivingNav } from "@/components/shell/driving-nav";

export default async function Vehicle({searchParams}:{searchParams:Promise<{id:string;kind?:string;sent?:string}>}) {
  const { sub } = await requireRole("instructor");
  const {id,kind,sent} = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = await getDb();
  const [car] = await db.select().from(vehicles).where(eq(vehicles.id,id));
  if (!car || car.status==="retired" || (kind && !["Vehicle remarks","Fuel expense","Maintenance expense"].includes(kind))) notFound();
  const [me] = await db.select({name:users.name}).from(users).where(eq(users.id,sub));
  const base = "/instructor/vehicle?id="+id;
  const today = schoolDay(new Date());
  const label = car.status === "breakdown" ? "Broken down" : car.status === "in_service" ? "In repair" : car.instructor ? "On road" : "Available";
  const papers = [
    { label: "Registration", ...paperStatus(car.registrationUntil, today) },
    { label: "Insurance", ...paperStatus(car.insuranceUntil, today) },
    { label: "Pollution", ...paperStatus(car.pollutionUntil, today) },
  ];
  return <>
    <Header name={me?.name ?? ""}/>
    <DrivingNav role="instructor" active="Vehicle"/>
    <main>
      <div className="route-heading">
        <Link href={kind ? base : "/instructor?tab=vehicle"} aria-label={kind ? "Back to vehicle details" : "Back to school fleet"}
          className="mr-1 grid size-11 shrink-0 place-items-center rounded-full bg-card"><ChevronLeft size={18}/></Link>
        <h1 className="flex-1">{kind || "Vehicle details"}</h1>
      </div>
      {kind ? <div className="grid max-w-2xl gap-4">
        <p className="text-sm text-muted-foreground">{car.name} · {car.regNumber} · {label}</p>
        <ReportForm id={id} kind={kind}/>
      </div> : <div className="fleet-layout">
        <VehicleSummary vehicle={{ id, type: car.type, name: car.name, reg: car.regNumber, capacity: car.capacity, label }} papers={papers}/>
        <div className="panel grid gap-4 p-5">
          {sent && <p role="status" className="rounded-2xl bg-accent-tint p-3 text-sm text-primary">Report submitted to admin.</p>}
          <History vehicle={id}/>
        </div>
      </div>}
    </main>
  </>;
}
