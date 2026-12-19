import { z } from "zod";
import { apiAuth, jsonError } from "@/server/auth/api";
import { routeDto } from "@/server/routing/dto";
import { checkoutVehicle } from "@/server/routing/fleet";
import { loadRoutes, startOfDay } from "@/server/routing/routes";
import { readJson, uuid } from "../../_lib/http";

export const dynamic = "force-dynamic";

const body = z.object({ vehicleId: uuid, sig: z.string().min(1).max(64), odometerKm: z.number().int().min(0).max(2_000_000).optional() });

/** Instructor scans the car QR and takes the car out, which also takes over the car's route for the current shift. */
export async function POST(req: Request) {
  const auth = await apiAuth(["instructor"]);
  if (auth instanceof Response) return auth;
  const input = await readJson(req, body);
  if (input instanceof Response) return input;

  const result = await checkoutVehicle({ instructorId: auth.sub, ...input });
  if (!result.ok) return jsonError(result.error, result.status);
  // The car's route for this shift, now active and yours.
  const [route] = result.routeId ? await loadRoutes(startOfDay(new Date()), { routeId: result.routeId }) : [];
  return Response.json(
    { assignment: result.assignment, warnings: result.warnings, route: route ? routeDto(route) : null, message: route ? null : "This car has no route this shift." },
    { status: result.created ? 201 : 200 },
  );
}
