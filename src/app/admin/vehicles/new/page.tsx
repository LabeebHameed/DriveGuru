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
  const sp = await searchParams;
  const staff = await listVehicleStaff();
  return (
    <AdminShell title="Add vehicle">
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-4 rounded-2xl p-5 ring-1 ring-foreground/10">
          <VehicleProfile staff={staff} today={ymd(new Date())} error={first(sp.error)} />
        </section>
      </div>
    </AdminShell>
  );
}
