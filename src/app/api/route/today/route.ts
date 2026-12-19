import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import { vehicleAssignments, vehicles } from "@/db/schema";
import { apiAuth } from "@/server/auth/api";
import { routeDto } from "@/server/routing/dto";
import { loadRoutes, startOfDay } from "@/server/routing/routes";
import { shiftOf } from "@/server/routing/shift";

export const dynamic = "force-dynamic";

/**
 * The route of the car the signed-in instructor has checked out, for the current shift: stops in order, the road path,
 * drive legs and warnings. `routes` is empty (with a message) when no car is out or the car has no route this shift.
 */
export async function GET() {
  const auth = await apiAuth(["instructor"]);
  if (auth instanceof Response) return auth;
  const now = new Date();
  const today = startOfDay(now);

  const db = await getDb();
  const [out] = await db
    .select({ id: vehicleAssignments.id, startedAt: vehicleAssignments.startedAt, vehicleId: vehicles.id, name: vehicles.name, regNumber: vehicles.regNumber })
    .from(vehicleAssignments)
    .innerJoin(vehicles, eq(vehicles.id, vehicleAssignments.vehicleId))
    .where(and(eq(vehicleAssignments.instructorId, auth.sub), isNull(vehicleAssignments.endedAt)));

  const routes = out ? await loadRoutes(today, { vehicleId: out.vehicleId, shift: shiftOf(now), now }) : [];
  const message = !out ? "No car checked out. Scan the car's QR to see its route." : routes.length === 0 ? `${out.name} has no route this shift.` : null;

  return Response.json({
    date: today.toISOString(),
    shift: shiftOf(now),
    assignment: out ? { id: out.id, startedAt: out.startedAt.toISOString(), vehicle: { id: out.vehicleId, name: out.name, regNumber: out.regNumber } } : null,
    routes: routes.map(routeDto),
    message,
  });
}
