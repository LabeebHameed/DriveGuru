import { apiAuth } from "@/server/auth/api";
import { dashboardData } from "@/features/admin/dashboard/data";
import { fleetLive } from "@/server/routing/fleet";

export const dynamic = "force-dynamic";

/** Every car that is checked out, with its latest position, short trail and the stop it is on. Polled by the admin map. */
export async function GET(request: Request) {
  const auth = await apiAuth(["admin"]);
  if (auth instanceof Response) return auth;
  if (new URL(request.url).searchParams.has("dashboard")) return Response.json(await dashboardData());
  const fleet = await fleetLive();
  return Response.json({ at: new Date().toISOString(), fleet });
}
