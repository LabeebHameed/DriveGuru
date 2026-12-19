import { and, desc, eq, ne } from "drizzle-orm";
import { getDb } from "@/db/client";
import { reports as r, vehicles as v, users } from "@/db/schema";

export async function history(vehicle?: string) {
  return (await getDb()).select({id:r.id, name:v.name, reg:v.regNumber, instructor:users.name,
    created:r.created, note:r.note, amount:r.amount, kind:r.kind, bill:r.bill, repair:r.repair})
    .from(r).innerJoin(v,eq(v.id,r.vehicle)).innerJoin(users,eq(users.id,r.author))
    .where(vehicle ? eq(r.vehicle,vehicle) : undefined).orderBy(desc(r.created));
}

export async function decide(id:string, field:"repair"|"bill", approve:boolean) {
  const db = await getDb();
  return db.transaction(async tx=>{
    const [report] = await tx.select({vehicle:r.vehicle}).from(r).where(eq(r.id,id));
    if (!report) return "Report unavailable.";
    const [car] = await tx.select().from(v).where(eq(v.id,report.vehicle)).for("update");
    if (!car) return "Vehicle unavailable.";
    if (field==="repair" && approve && car.instructor) return "Release the vehicle assignment before sending it for repair.";
    if (field==="repair" && approve && car.status==="retired") return "Vehicle retired.";
    const changed = await tx.update(r).set({[field]:approve?"Approved":"Rejected"})
      .where(and(eq(r.id,id),eq(r[field],"Pending"))).returning({id:r.id});
    if (!changed.length) return "Already reviewed.";
    if (field==="repair" && approve) await tx.update(v).set({status:"in_service"}).where(and(eq(v.id,car.id),ne(v.status,"retired")));
    return "";
  });
}
