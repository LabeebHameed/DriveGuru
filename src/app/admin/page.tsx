import { History } from "@/features/fleet/history";
import { paperwork } from "@/features/fleet/report-actions";
import { eq, ne } from "drizzle-orm";
import { getDb } from "@/db/client";
import { vehicles as v, users } from "@/db/schema";
import { Stickers } from "@/features/fleet/stickers";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AdminShell } from "@/components/shell/admin-shell";
import { getAdminStats } from "@/features/admin/queries";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  await requireRole("admin");
  const db = await getDb();
  const cars = await db.select({registration:v.registrationUntil,insurance:v.insuranceUntil,pollution:v.pollutionUntil,id:v.id,qr:v.qr,name:v.name,regNumber:v.regNumber,assigned:v.assigned,status:v.status,owner:users.name})
    .from(v).leftJoin(users,eq(v.instructor,users.id)).where(ne(v.status,"retired")).orderBy(v.name);
  const stats = await getAdminStats();
  const cards = [
    { label: "Students", value: stats.students },
    { label: "Instructors", value: stats.instructors },
    { label: "Lessons today", value: stats.lessonsToday },
    { label: "Vehicles", value: stats.vehicles },
  ];

  return (
    <AdminShell>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label}>
            <CardHeader>
              <CardTitle className="text-muted-foreground">{c.label}</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-semibold">{c.value}</CardContent>
          </Card>
        ))}
      </div>
      <section className="mt-6 grid gap-4 print:hidden">
        <History/>
        <details className="rounded-xl border bg-card p-4"><summary className="cursor-pointer font-semibold">Vehicle paperwork</summary>
          {cars.map(car=><form action={paperwork} key={car.id} className="mt-4 flex flex-wrap items-end gap-3 border-t pt-4 text-sm">
            <input type="hidden" name="id" value={car.id}/><strong>{car.name} · {car.regNumber}</strong>
            {(["registration","insurance","pollution"] as const).map(k=><label key={k} className="grid gap-1 capitalize">{k} expiry<input className="rounded-lg border p-2" type="date" name={k} defaultValue={car[k]??""}/></label>)}
            <button className="rounded-lg bg-primary px-4 py-2 text-primary-foreground">Save dates</button>
          </form>)}
        </details>
      </section>
      <Stickers cars={cars}/>
    </AdminShell>
  );
}
