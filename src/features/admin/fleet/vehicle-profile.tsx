"use client";

import Link from "next/link";
import { useAdminForm } from "../students/action-form";
import { useState } from "react";
import { IconPencil as PencilIcon } from "@tabler/icons-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { box, field, Item } from "../students/profile-ui";
import { addVehicle, updateVehicle } from "./actions";
import { VehiclePortrait } from "./vehicle-portrait";
import { PAPER_FIELDS, paperStatus, type PaperKey } from "./papers";

export type VehicleValues = {
  id: string;
  name: string;
  regNumber: string;
  type: "car" | "two_wheeler";
  status: "available" | "in_service" | "breakdown" | "retired";
  dualControl: boolean;
  odometerKm: number;
  contactUserId: string | null;
} & Record<PaperKey, string | null>;

const STATUS: Record<VehicleValues["status"], string> = { available: "Available", in_service: "In service", breakdown: "Breakdown", retired: "Retired" };
const fmt = (d: string | null) => (d ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${d}T00:00:00`)) : null);

function V({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <span className={cn(box, "border-transparent", !children && "text-muted-foreground", className)}>
      <span className="truncate">{children || "—"}</span>
    </span>
  );
}

/** The vehicle card, built like the student and instructor cards: icon, name, Edit, then details and papers. */
export function VehicleProfile({
  vehicle,
  staff,
  contactName = null,
  today,
  error,
  back,
}: {
  back?: string;
  vehicle?: VehicleValues;
  staff: { id: string; name: string; role: string }[];
  contactName?: string | null;
  today: string;
  error?: string;
}) {
  const creating = !vehicle;
  const v: VehicleValues = vehicle ?? {
    id: "",
    name: "",
    regNumber: "",
    type: "car",
    status: "available",
    dualControl: true,
    odometerKm: 0,
    contactUserId: null,
    insuranceExpiresOn: null,
    pucExpiresOn: null,
    fitnessExpiresOn: null,
    nextServiceDueOn: null,
  };
  const [editing, setEditing] = useState(creating);
  const [key, setKey] = useState(0);
  const [type, setType] = useState(v.type);
  const { state, submit, pending, clear } = useAdminForm((_, form) => creating ? addVehicle(form) : updateVehicle(form), () => setEditing(false));

  return (
    <form key={key} onSubmit={submit} className="flex flex-col gap-5 sm:flex-row">
      {back && <input type="hidden" name="back" value={back} />}
      {creating ? null : <input type="hidden" name="id" value={v.id} />}
      <div className="vehicle-art vehicle-profile-art">
        <VehiclePortrait type={type} name={v.name} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="admin-profile-heading flex items-start justify-between gap-3">
          {creating ? (
            <Item label="Name" className="max-w-md flex-1">
              <input name="name" required placeholder="Car 7 – Maruti Swift" className={field} />
            </Item>
          ) : (
          <div className="max-w-md min-w-0 flex-1">
            {editing ? (
              <input name="name" aria-label="Name" required defaultValue={v.name} className={cn(field, "h-10 text-2xl font-semibold")} />
            ) : (
              <h2 className={cn(box, "h-10 border-transparent text-2xl font-semibold")}>{v.name}</h2>
            )}
          </div>
          )}
          <div className={cn("flex shrink-0 items-center gap-2", creating && "pt-4")}>

            {creating ? (
              <>
                <Link href="/admin/vehicles" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                  Cancel
                </Link>
                <Button type="submit" disabled={pending} size="sm">
                  Add vehicle
                </Button>
              </>
            ) : editing ? (
              <>
                <Button type="button" variant="ghost" size="sm" onClick={() => (clear(), setEditing(false), setKey((k) => k + 1))}>
                  Cancel
                </Button>
                <Button type="submit" disabled={pending} size="sm">
                  Save
                </Button>
              </>
            ) : (
              <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
                <PencilIcon />
                Edit
              </Button>
            )}
          </div>
        </div>

        {(state.error || error) && <p role="alert" className="text-destructive">{state.error || error}</p>}
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 xl:grid-cols-4">
            <Item label="Registration">
              {creating ? <input name="regNumber" minLength={3} required placeholder="MH 12 AB 1234" className={cn(field, "uppercase")} /> : <V>{v.regNumber}</V>}
            </Item>
            <Item label="Type">
              {creating ? (
                <select name="type" value={type} onChange={(e) => setType(e.target.value as VehicleValues["type"])} className={field}>
                  <option value="car">Car</option>
                  <option value="two_wheeler">Two-wheeler</option>
                </select>
              ) : (
                <V>{v.type === "car" ? "Car" : "Two-wheeler"}</V>
              )}
            </Item>
            <Item label="Status">
              {creating ? (
                <V>Available</V>
              ) : editing ? (
                <select name="status" defaultValue={v.status} className={field}>
                  {Object.entries(STATUS).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              ) : (
                <V className={v.status === "breakdown" ? "text-destructive" : undefined}>{STATUS[v.status]}</V>
              )}
            </Item>
            <Item label="Odometer (km)">
              {editing ? <input name="odometerKm" type="number" min={0} defaultValue={v.odometerKm} className={field} /> : <V>{`${v.odometerKm.toLocaleString("en-IN")} km`}</V>}
            </Item>
          </div>

          <section id="papers" className="vehicle-paper-panel">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3>Documents & service dates</h3>
              {!editing && <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>Edit dates</Button>}
            </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 xl:grid-cols-4">
            {PAPER_FIELDS.map((p) => {
              const s = paperStatus(v[p.key], today);
              return (
                <Item key={p.key} label={p.label}>
                  {editing ? (
                    <input name={p.key} type="date" defaultValue={v[p.key] ?? ""} className={field} />
                  ) : (
                    <V className={s === "expired" ? "text-destructive" : s === "due" ? "text-amber-600 dark:text-amber-400" : undefined}>
                      {v[p.key] ? `${fmt(v[p.key])}${s === "expired" ? " · expired" : s === "due" ? " · due soon" : ""}` : null}
                    </V>
                  )}
                </Item>
              );
            })}
          </div>
          </section>

          <div className="grid grid-cols-2 gap-x-6 gap-y-3 xl:grid-cols-4">
            <Item label="Breakdown contact" className="col-span-2">
              {editing ? (
                <select name="contactUserId" defaultValue={v.contactUserId ?? ""} className={field}>
                  <option value="">None</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.role})
                    </option>
                  ))}
                </select>
              ) : (
                <V>{contactName}</V>
              )}
            </Item>
          </div>

          <div className="flex h-6 flex-wrap items-center gap-x-6 gap-y-1 px-2 text-xs text-muted-foreground">
            {editing ? (
              <label className="flex items-center gap-1.5 text-foreground">
                <input type="checkbox" name="dualControl" defaultChecked={v.dualControl} className="size-3.5 accent-primary" />
                Dual control
              </label>
            ) : (
              <span>{v.dualControl ? "Dual control" : "No dual control"}</span>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
