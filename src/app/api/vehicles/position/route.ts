import { z } from "zod";
import { apiAuth, jsonError } from "@/server/auth/api";
import { recordPosition } from "@/server/routing/fleet";
import { dateInput, readJson } from "../../_lib/http";

export const dynamic = "force-dynamic";

const body = z.object({
  vehicleId: z.uuid().optional(),
  assigned: dateInput.optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  speedKmh: z.number().min(0).max(400).optional(),
  heading: z.number().min(0).max(360).optional(),
  accuracyM: z.number().min(0).max(100_000).optional(),
  recordedAt: dateInput.optional(),
});

/** GPS fix from the instructor's phone while a car is out (every ~15 s). */
export async function POST(req: Request) {
  const auth = await apiAuth(["instructor"]);
  if (auth instanceof Response) return auth;
  const input = await readJson(req, body);
  if (input instanceof Response) return input;

  const result = await recordPosition(auth.sub, input);
  if (!result.ok) return jsonError(result.error, result.status);
  return new Response(null, { status: 204 });
}
