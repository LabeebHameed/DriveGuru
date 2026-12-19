import { AdminShell } from "@/components/shell/admin-shell";
import { listVehicleStaff } from "@/features/admin/fleet/queries";
import { first } from "@/features/admin/fleet/ui";
import { VehicleProfile } from "@/features/admin/fleet/vehicle-profile";
import { requireRole } from "@/server/auth/session";
import { ymd } from "@/server/scheduling/rules";

export const metadata = { title: "Add vehicle" };
export const dynamic = "force-dynamic";

export default async function NewVehiclePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("admin");
  const [sp, staff] = await Promise.all([searchParams, listVehicleStaff()]);
  return (
    <AdminShell title="Add vehicle">
      <section className="rounded-2xl border bg-card p-5">
        <h2 className="mb-5 text-xl font-semibold tracking-tight">Vehicle details</h2>
        <VehicleProfile staff={staff} today={ymd(new Date())} error={first(sp.error)} />
      </section>
    </AdminShell>
  );
}
