import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import { vehicles } from "@/db/schema";
import { requireRole } from "@/server/auth/session";
import { ReportForm } from "@/features/fleet/forms";
import { History } from "@/features/fleet/history";

export default async function Vehicle({searchParams}:{searchParams:Promise<{id:string;kind?:string;sent?:string}>}) {
  await requireRole("instructor");
  const {id,kind,sent} = await searchParams;
  if (!z.uuid().safeParse(id).success) notFound();
  const [car] = await (await getDb()).select().from(vehicles).where(eq(vehicles.id,id));
  if (!car || car.status==="retired" || (kind && !["Vehicle remarks","Fuel expense","Maintenance expense"].includes(kind))) notFound();
  const base = "/instructor/vehicle?id="+id;
  return <main className="mx-auto grid max-w-md gap-5 px-4 py-6">
    <Link href={kind?base:"/instructor?tab=vehicle"} className="text-sm font-medium text-primary">← {kind?"Vehicle details":"School fleet"}</Link>
    <header><h1 className="text-2xl font-semibold tracking-tight">{kind||car.name}</h1>
      <p className="text-sm text-muted-foreground">{kind && car.name+" · "}{car.regNumber} · {car.status==="in_service"?"In repair":car.instructor?"On road":"Available"}</p></header>
    {kind ? <ReportForm id={id} kind={kind}/> : <>
      {sent && <p role="status" className="rounded-xl bg-primary/10 p-3 text-sm text-primary">Report submitted to admin.</p>}
      <section><h2 className="mb-2 font-semibold">Paperwork · valid until</h2>
        <dl className="divide-y rounded-2xl border bg-card px-4 text-sm">
          {[["Registration",car.registrationUntil],["Insurance",car.insuranceUntil],["Pollution certificate",car.pollutionUntil]].map(([label,value])=>
            <div key={label} className="flex justify-between py-3"><dt>{label}</dt><dd>{value||"Not recorded"}</dd></div>)}
        </dl>
      </section>
      <Link href={base+"&kind=Vehicle%20remarks"} className="rounded-xl bg-primary p-3 text-center font-medium text-primary-foreground">Add remarks or request repair</Link>
      <History vehicle={id}/>
    </>}
  </main>;
}
