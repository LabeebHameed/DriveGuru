import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { vehicles } from "@/db/schema";
import { CheckIns, type Pickup } from "./check-in";

const runtime = globalThis as typeof globalThis & { stickerDemo?: CheckIns };
export const demoCheckIns = runtime.stickerDemo ??= new CheckIns();

export async function getDemoPickup(type: "car" | "two_wheeler"): Promise<Pickup | null> {
  if (process.env.NODE_ENV !== "development") return null;
  const db = await getDb();
  const registration = type === "car" ? "KA01CD5678" : "KA01AB1234";
  const [vehicle] = await db.select().from(vehicles).where(eq(vehicles.regNumber, registration));
  if (!vehicle || vehicle.status !== "available" || vehicle.type !== type) return null;
  return {
    vehicleId: vehicle.id, model: vehicle.name, registration,
    label: "Shaniwar Wada · Main gate",
    route: [
      [73.8528, 18.5196], [73.8532, 18.51975], [73.8537, 18.5201],
      [73.8542, 18.52065], [73.85465, 18.5209], [73.8552, 18.52105],
      [73.8559, 18.52106], [73.85595, 18.52072],
    ],
  };
}
