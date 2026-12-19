import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { vehicles, pickups } from "@/db/schema";
import { VehicleScan, Refresh } from "@/features/fleet/controls";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MobileShell } from "@/components/shell/mobile-shell";
import { getStudentDashboard } from "@/features/student/queries";
import { formatDate, formatTime } from "@/lib/format";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "My course" };
export const dynamic = "force-dynamic";

export default async function StudentPage() {
  const session = await requireRole("student");
  const db = await getDb();
  const [ride] = await db.select({name:vehicles.name, reg:vehicles.regNumber, confirmed:pickups.confirmed})
    .from(pickups).innerJoin(vehicles,eq(vehicles.id,pickups.vehicle)).where(eq(pickups.student,session.sub));
  const data = await getStudentDashboard(session.sub);

  return (
    <MobileShell home="/student">
      <div className="mb-4">
        {ride ? <><Refresh/><p className="rounded-xl border bg-card p-4">{ride.name} · {ride.reg}<br/>{ride.confirmed?"Checked in":"Awaiting instructor confirmation"}</p></> : <VehicleScan student/>}
      </div>
      {!data ? (
        <p className="text-sm text-muted-foreground">No active course.</p>
      ) : (
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardDescription>{data.courseName}</CardDescription>
              <CardTitle className="text-3xl">
                {data.progress.left ?? data.progress.done}{" "}
                <span className="text-base font-normal text-muted-foreground">
                  {data.progress.left === null ? "lessons done" : "lessons left"}
                </span>
              </CardTitle>
            </CardHeader>
            {data.progress.total !== null && (
              <CardContent className="text-muted-foreground">
                {data.progress.done} of {data.progress.total} done
              </CardContent>
            )}
          </Card>

          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-medium text-muted-foreground">Next lesson</h2>
            {data.next ? (
              <Card size="sm">
                <CardContent>
                  <div className="font-medium">
                    {formatDate(data.next.startsAt)}, {formatTime(data.next.startsAt)}
                  </div>
                  <div className="text-muted-foreground">with {data.next.instructor}</div>
                </CardContent>
              </Card>
            ) : (
              <p className="text-sm text-muted-foreground">Nothing scheduled.</p>
            )}
          </section>

          {data.upNext.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-sm font-medium text-muted-foreground">Up next</h2>
              <ul className="flex flex-col divide-y rounded-2xl bg-card ring-1 ring-foreground/10">
                {data.upNext.map((l) => (
                  <li key={l.id} className="flex items-center justify-between px-4 py-3 text-sm">
                    <span>
                      {formatDate(l.startsAt)}, {formatTime(l.startsAt)}
                    </span>
                    <span className="text-muted-foreground">{l.instructor}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </MobileShell>
  );
}
