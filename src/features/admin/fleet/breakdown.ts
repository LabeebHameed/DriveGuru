import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { breakdowns, users, vehicles } from "@/db/schema";
import { notify } from "@/server/notify";
import { rerouteVehicle } from "@/server/routing/reroute";
import { reassignVehicle } from "@/server/scheduling/reassign";

/** "Car 7 won't start!": log it, take the vehicle off the road, alert people and re-plan its routes or classes onto other vehicles. */
export async function reportBreakdown({
  vehicleId,
  description,
  reportedById,
}: {
  vehicleId: string;
  description: string;
  reportedById: string | null;
}): Promise<{ breakdownId: string; moved: number; unresolved: number }> {
  const db = await getDb();
  const [vehicle] = await db.select().from(vehicles).where(eq(vehicles.id, vehicleId)).limit(1);
  if (!vehicle) throw new Error("Vehicle not found");

  const [row] = await db.insert(breakdowns).values({ vehicleId, description, reportedById }).returning({ id: breakdowns.id });
  await db.update(vehicles).set({ status: "breakdown" }).where(eq(vehicles.id, vehicleId));

  const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, "admin"));
  const recipients = [...admins.map((a) => a.id), ...(vehicle.contactUserId ? [vehicle.contactUserId] : [])];
  await notify(recipients, {
    kind: "breakdown",
    title: `${vehicle.name} (${vehicle.regNumber}) has broken down`,
    body: description,
    href: `/admin/vehicles/${vehicleId}`,
  });

  // Routes (cars) and scooter classes go through the route planner; lessons not on a route (no pickup) are moved one by one.
  const now = new Date();
  const planned = await rerouteVehicle(vehicleId, now);
  const { moved: movedLoose, unresolved } = await reassignVehicle(vehicleId, now);
  const moved = planned.lessonsMoved + movedLoose;

  if (unresolved.length) {
    const list = unresolved.map((u) => `${u.student} (${u.startsAt.toLocaleString("en-IN")})`).join("; ");
    await notify(admins.map((a) => a.id), {
      kind: "breakdown",
      title: `${unresolved.length} lesson(s) need a new car after ${vehicle.name} broke down`,
      body: `No free car found for: ${list}`,
      href: "/admin/schedule",
    });
  }

  return { breakdownId: row!.id, moved, unresolved: unresolved.length + planned.needsRebooking };
}
