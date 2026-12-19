import Image from "next/image";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { vehicles } from "@/db/schema";
import type { Pickup } from "@/features/student/check-in";
import { stickerImage } from "@/features/student/qr";
import { stickerCode } from "@/features/student/sticker";

export async function StickerSamples({ pickup }: { pickup: Pickup }) {
  if (process.env.NODE_ENV !== "development") return null;
  const db = await getDb();
  const [other] = await db.select().from(vehicles).where(eq(vehicles.regNumber, "KA01EF9012"));
  const samples = [pickup];
  if (other && other.id !== pickup.vehicleId) {
    samples.push({ ...pickup, vehicleId: other.id, registration: other.regNumber, model: other.name });
  }
  return (
    <details className="rounded-2xl border bg-card p-4">
      <summary className="cursor-pointer font-medium">Demo vehicle stickers</summary>
      <p className="my-3 text-sm text-muted-foreground">
        Open a sticker on another screen or print it. Simulate arrival, tap Yes and scan the sticker.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {samples.map(({ vehicleId, registration, model }) => {
          const image = stickerImage(stickerCode(vehicleId), model, registration);
          return (
            <div key={vehicleId} className="rounded-xl border bg-white p-3 text-center text-black">
              <Image className="mx-auto mb-2" unoptimized width={200} height={260} src={image} alt={model + " " + registration} />
              <a className="text-sm text-primary underline" href={image} download={registration + ".svg"}>
                Download sticker
              </a>
            </div>
          );
        })}
      </div>
    </details>
  );
}
