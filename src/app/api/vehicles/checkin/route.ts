import { z } from "zod";
import { apiAuth, jsonError } from "@/server/auth/api";
import { checkinVehicle } from "@/server/routing/fleet";
import { readJson } from "../../_lib/http";

export const dynamic = "force-dynamic";

const body = z.object({ odometerKm: z.number().int().min(0).max(2_000_000).optional() });

/** Instructor hands the car back (scan again or a button). Closes the assignment and updates the odometer. */
export async function POST(req: Request) {
  const auth = await apiAuth(["instructor"]);
  if (auth instanceof Response) return auth;
  // The body is optional: an empty POST just checks in.
  const text = await req.clone().text();
  const input = text.trim() ? await readJson(req, body) : {};
  if (input instanceof Response) return input;

  const result = await checkinVehicle({ instructorId: auth.sub, odometerKm: input.odometerKm });
  if (!result.ok) return jsonError(result.error, result.status);
  return Response.json({ assignment: result.assignment });
}
