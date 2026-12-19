import { PlusIcon } from "lucide-react";
import { AdminShell } from "@/components/shell/admin-shell";
import { listVehicleStaff } from "@/features/admin/fleet/queries";
import { first } from "@/features/admin/fleet/ui";
import { VehicleProfile } from "@/features/admin/fleet/vehicle-profile";
import { Empty } from "@/features/admin/ui";
import { requireRole } from "@/server/auth/session";
import { ymd } from "@/server/scheduling/rules";

export const metadata = { title: "Add vehicle" };
export const dynamic = "force-dynamic";

const ROWS = [
  { label: "Breakdowns", text: "None logged", action: "Report" },
  { label: "Service", text: "No services logged", action: "Log" },
  { label: "Fuel and running cost", text: "No fuel logged", action: "Log" },
  { label: "Fines", text: "No fines", action: "Add" },
];

/** Same layout as the vehicle page: card, then Breakdowns, Service, Fuel and Fines rows, then Lessons. */
export default async function NewVehiclePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("admin");
  const sp = await searchParams;
  const staff = await listVehicleStaff();
  return (
    <AdminShell title="Add vehicle">
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-4 rounded-2xl p-5 ring-1 ring-foreground/10">
          <VehicleProfile staff={staff} today={ymd(new Date())} error={first(sp.error)} />
          <div className="flex flex-col divide-y border-t text-sm text-muted-foreground [&>div]:py-2">
            {ROWS.map((r) => (
              <div key={r.label} className="flex items-center justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-medium">{r.label}</span>
                  <span>{r.text}</span>
                </div>
                <span className="flex h-7 items-center gap-1 rounded-lg border px-2.5 text-xs opacity-40" title="Add the vehicle first">
                  <PlusIcon className="size-3" />
                  {r.action}
                </span>
              </div>
            ))}
          </div>
        </section>
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium">Lessons · 0 upcoming</h2>
          <Empty>Lessons show here once they are booked in this vehicle.</Empty>
        </section>
      </div>
    </AdminShell>
  );
}
