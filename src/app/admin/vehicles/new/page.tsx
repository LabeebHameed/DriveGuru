import { AdminShell } from "@/components/shell/admin-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addVehicle } from "@/features/admin/fleet/actions";
import { PAPER_FIELDS } from "@/features/admin/fleet/papers";
import { F, first, Notice } from "@/features/admin/fleet/ui";
import { Select } from "@/features/admin/ui";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "New vehicle" };
export const dynamic = "force-dynamic";

export default async function NewVehiclePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("admin");
  const sp = await searchParams;
  return (
    <AdminShell title="New vehicle">
      <div className="flex flex-col gap-4">
        <Notice error={first(sp.error)} />
        <form action={addVehicle} className="flex flex-wrap items-end gap-3 rounded-2xl p-4 ring-1 ring-foreground/10">
          <F label="Name">
            <Input name="name" required placeholder="Car 7" />
          </F>
          <F label="Registration">
            <Input name="regNumber" required placeholder="KA 01 AB 1234" />
          </F>
          <F label="Type">
            <Select name="type" defaultValue="car">
              <option value="car">Car</option>
              <option value="two_wheeler">Two-wheeler</option>
            </Select>
          </F>
          <F label="Odometer (km)">
            <Input name="odometerKm" type="number" min={0} defaultValue={0} />
          </F>
          {PAPER_FIELDS.map((p) => (
            <F key={p.key} label={p.label}>
              <Input name={p.key} type="date" />
            </F>
          ))}
          <label className="flex items-center gap-2 pb-2 text-sm">
            <input type="checkbox" name="dualControl" /> Dual control
          </label>
          <Button type="submit">Add vehicle</Button>
        </form>
      </div>
    </AdminShell>
  );
}
