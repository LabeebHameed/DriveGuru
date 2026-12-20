import "server-only";
import { and, count, eq, gte, lt, ne } from "drizzle-orm";
import { getDb } from "@/db/client";
import { lessons, vehicles } from "@/db/schema";
import { fleetLive } from "@/server/routing/fleet";
import { startOfIstDay } from "@/server/scheduling/rules";

export async function dashboardData() {
  const now = new Date();
  const today = startOfIstDay(now).getTime();
  const db = await getDb();
  const [fleet, inventory, completed] = await Promise.all([
    fleetLive(now),
    db.select({ id: vehicles.id, name: vehicles.name, plate: vehicles.regNumber, status: vehicles.status, type: vehicles.type })
      .from(vehicles).where(ne(vehicles.status, "retired")).orderBy(vehicles.name),
    Promise.all([1, 7, 30].map(async days => {
      const [result] = await db.select({ n: count() }).from(lessons)
        .where(and(eq(lessons.status, "completed"), gte(lessons.startsAt, new Date(today - (days - 1) * 86400000)), lt(lessons.startsAt, new Date(today + 86400000))));
      return result?.n ?? 0;
    })),
  ]);
  return { at: now.toISOString(), inventory, completed, fleet: fleet.map(c => ({
    ...c, startedAt: c.startedAt.toISOString(),
    position: c.position && { ...c.position, recordedAt: c.position.recordedAt.toISOString() },
    currentStop: c.currentStop && { ...c.currentStop, startsAt: c.currentStop.startsAt.toISOString() },
  })) };
}
export type DashboardData = Awaited<ReturnType<typeof dashboardData>>;
