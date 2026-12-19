import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ChevronLeft, Fuel, TriangleAlert, Wrench } from "lucide-react";
import { z } from "zod";
import { getDb } from "@/db/client";
import { users, vehicles } from "@/db/schema";
import { requireRole } from "@/server/auth/session";
import { ReportForm } from "@/features/fleet/forms";
import { History } from "@/features/fleet/history";
import { paperStatus } from "@/features/instructor/papers";
import { schoolDay } from "@/features/student/report";
import { Header } from "../header";
import { TabBar } from "../tab-bar";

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
  const tile = "flex h-[76px] flex-col items-center justify-center gap-[7px] rounded-[22px] border bg-card text-xs";
  return <div className="mx-auto min-h-svh max-w-md px-4 pb-28">
    <Header name={me?.name ?? ""}/>
    <main className="grid gap-4">
      <div className="flex items-center gap-3">
        <Link href={kind?base:"/instructor?tab=vehicle"} aria-label={kind?"Back to vehicle details":"Back to school fleet"}
          className="grid size-9 shrink-0 place-items-center rounded-full border bg-card"><ChevronLeft size={16}/></Link>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight">{kind||car.name}</h1>
          <p className="text-xs text-muted-foreground">{kind && car.name+" · "}{car.regNumber} · {car.status==="in_service"?"In repair":car.instructor?"On road":"Available"}</p>
        </div>
      </div>
      {kind ? <ReportForm id={id} kind={kind}/> : <>
        {sent && <p role="status" className="rounded-2xl bg-accent-tint p-3 text-sm text-primary">Report submitted to admin.</p>}
        <section aria-label="Paperwork" className="grid grid-cols-3 gap-1.5 rounded-[28px] border bg-card p-3">
          {[["Registration",car.registrationUntil],["Insurance",car.insuranceUntil],["Pollution",car.pollutionUntil]].map(([label,value])=>{
            const p = paperStatus(value,today);
            return <div key={label} className={"rounded-[14px] px-2.5 py-[9px] "+(p.tone==="warn"?"bg-warn-tint text-warn":"bg-background")}>
              <div className={"text-[10px] "+(p.tone==="warn"?"":"text-muted-foreground")}>{label}</div>
              <div className="mt-0.5 text-xs font-medium">{p.text}</div>
            </div>;
          })}
        </section>
        <section className="grid grid-cols-3 gap-2">
          <Link className={tile} href={base+"&kind=Fuel%20expense"}><Fuel size={20} strokeWidth={1.8} aria-hidden="true"/>Log fuel</Link>
          <Link className={tile} href={base+"&kind=Maintenance%20expense"}><Wrench size={20} strokeWidth={1.8} aria-hidden="true"/>Service</Link>
          <Link className={tile+" !border-0 !bg-bad-tint font-medium text-bad"} href={base+"&kind=Vehicle%20remarks"}><TriangleAlert size={20} strokeWidth={1.8} aria-hidden="true"/>Report issue</Link>
        </section>
        <History vehicle={id}/>
      </>}
    </main>
    <TabBar active="Vehicle"/>
  </div>;
}
