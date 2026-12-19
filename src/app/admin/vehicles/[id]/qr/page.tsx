import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { getDb } from "@/db/client";
import { vehicles } from "@/db/schema";
import { QrPrintButton } from "@/features/admin/fleet/qr-print-button";
import { buttonVariants } from "@/components/ui/button";
import { requireRole } from "@/server/auth/session";
import { env } from "@/server/env";
import { signVehicleQr, vehicleQrPath } from "@/server/routing/qr";
import { uuid } from "@/app/api/_lib/http";

export const metadata = { title: "Vehicle QR sticker" };
export const dynamic = "force-dynamic";

/** The sticker for a car: name, registration and the QR instructors and learners scan. Print it from here. */
export default async function VehicleQrPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin");
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const db = await getDb();
  const [v] = await db.select().from(vehicles).where(eq(vehicles.id, id));
  if (!v) notFound();

  // Phones open the scanned text, so it must be a full URL on this site.
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const url = `${proto}://${host}${vehicleQrPath(v.id, signVehicleQr(v.id, v.qrSecret, env.sessionSecret))}`;
  const svg = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M", width: 320 });

  return (
    <main className="mx-auto flex max-w-md flex-col items-center gap-6 p-8 print:p-0">
      <div className="flex w-full items-center justify-between print:hidden">
        <Link href={`/admin/vehicles/${v.id}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          Back to vehicle
        </Link>
        <QrPrintButton />
      </div>
      <section className="flex w-full flex-col items-center gap-4 rounded-2xl p-8 text-center ring-1 ring-foreground/10 print:rounded-none print:ring-0">
        <p className="text-xs font-medium text-muted-foreground">FirstGear Driving School</p>
        <h1 className="text-2xl font-semibold tracking-tight">{v.name}</h1>
        <p className="font-mono text-lg tracking-widest">{v.regNumber}</p>
        <div className="size-72 [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="max-w-60 text-sm text-muted-foreground">Instructors scan to take the car out and hand it back. Learners scan to get in.</p>
      </section>
      <p className="text-xs text-muted-foreground print:hidden">Rotating the QR secret on the vehicle page makes every printed copy of this sticker stop working.</p>
    </main>
  );
}
