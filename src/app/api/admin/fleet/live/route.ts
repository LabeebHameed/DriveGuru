import { apiAuth } from "@/server/auth/api";
import { fleetLive } from "@/server/routing/fleet";

export const dynamic = "force-dynamic";

/** Every car that is checked out, with its latest position, short trail and the stop it is on. Polled by the admin map. */
export async function GET() {
  const auth = await apiAuth(["admin"]);
  if (auth instanceof Response) return auth;
  const fleet = await fleetLive();
  return Response.json({ at: new Date().toISOString(), fleet });
}
