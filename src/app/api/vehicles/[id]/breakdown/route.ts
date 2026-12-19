import { z } from "zod";
import { apiAuth, jsonError } from "@/server/auth/api";
import { reportBreakdown } from "@/features/admin/fleet/breakdown";
import { readJson, uuid } from "../../../_lib/http";

export const dynamic = "force-dynamic";

const body = z.object({ description: z.string().trim().min(3).max(1000) });

/** Report a vehicle breakdown: the fleet flow logs it, pulls the car and moves today's lessons onto another vehicle. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiAuth(["instructor", "admin"]);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  if (!uuid.safeParse(id).success) return jsonError("Vehicle not found.", 404);
  const input = await readJson(req, body);
  if (input instanceof Response) return input;

  try {
    const result = await reportBreakdown({ vehicleId: id, description: input.description, reportedById: auth.sub });
    return Response.json(result, { status: 201 });
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Could not report the breakdown.", 400);
  }
}
