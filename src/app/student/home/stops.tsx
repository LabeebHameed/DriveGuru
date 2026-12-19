"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import type { lessons } from "@/db/schema";
import { MapView, type MapMarker } from "@/components/map/map-view";
import { cn } from "@/lib/utils";
import { saveStops } from "./save-stops";

type Stops = NonNullable<typeof lessons.$inferSelect.stops>;
type Field = "pickup" | "drop";

const names: Record<Field, string> = { pickup: "Pickup", drop: "Drop-off" };
const colors: Record<Field, string> = { pickup: "#17603f", drop: "#151515" };

/** The "Edit stops" pill and the sheet where the learner drops pickup and drop-off pins on the map. */
export function LessonStops({ id, stops, locked }: { id: string; stops: Stops | null; locked: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [field, choose] = useState<Field>("pickup");
  const [points, setPoints] = useState<Partial<Stops>>(stops ?? {});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  // The map is only mounted while the sheet is open, so it is created at full size.
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  const markers = useMemo<MapMarker[]>(
    () => (["pickup", "drop"] as const).flatMap(key => {
      const point = points[key];
      return point ? [{ id: key, lng: point[0], lat: point[1], shape: "pin" as const, draggable: true, color: colors[key], title: names[key] }] : [];
    }),
    [points],
  );

  if (locked) return <span className="text-[11px] text-muted-foreground">Stops are locked</span>;

  function start() {
    setPoints(stops ?? {});
    choose("pickup");
    setMessage("");
    setOpen(true);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!points.pickup) return setMessage("Choose a pickup point.");
    setBusy(true);
    try {
      const error = await saveStops(id, { pickup: points.pickup, drop: points.drop ?? points.pickup, label: points.label ?? "" });
      if (error) setMessage(error);
      else dialog.current?.close();
    } catch {
      setMessage("Could not save. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const point = points[field];
  return <>
    <button type="button" aria-haspopup="dialog" onClick={start}
      className="inline-flex h-8 items-center justify-center rounded-full bg-muted px-3 text-xs hover:bg-accent-tint">
      {stops ? "Edit stops" : "Set stops"}
    </button>
    <dialog ref={dialog} aria-label="Pickup and drop-off" onClose={() => setOpen(false)}
      onCancel={event => { if (busy) event.preventDefault(); }}
      className="m-auto max-h-[92svh] w-[min(94vw,28rem)] overflow-y-auto rounded-3xl bg-card p-5 text-sm text-foreground shadow-xl backdrop:bg-black/50">
      {open && <form className="grid gap-3" onSubmit={save}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{stops ? "Edit pickup and drop-off" : "Set pickup and drop-off"}</h2>
          <button type="button" disabled={busy} aria-label="Close" onClick={() => dialog.current?.close()}
            className="grid size-9 place-items-center rounded-full bg-muted"><X size={16} aria-hidden="true" /></button>
        </div>
        <div className="flex gap-2">{(["pickup", "drop"] as const).map(key =>
          <button type="button" key={key} aria-pressed={field === key} onClick={() => choose(key)}
            className={cn("h-9 flex-1 rounded-full border text-xs font-medium aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background")}>
            {names[key]} {points[key] ? "✓" : ""}
          </button>)}
        </div>
        <MapView markers={markers} fit fitKey="stops" className="h-72 rounded-2xl"
          onClick={p => setPoints(current => ({ ...current, [field]: [p.lng, p.lat] }))}
          onMarkerDrag={(key, p) => setPoints(current => ({ ...current, [key]: [p.lng, p.lat] }))} />
        <p className="text-xs text-muted-foreground">
          {point ? `${names[field]}: ${[...point].reverse().map(n => n.toFixed(5)).join(", ")} · tap the map or drag the pin to move it` :
            field === "drop" ? "Tap the map to set a drop-off, or leave it to return to your pickup point." : "Tap the map to choose your pickup point."}
        </p>
        <label className="grid gap-1 font-medium">Pickup landmark
          <input required maxLength={100} placeholder="e.g. Main gate" value={points.label ?? ""}
            onChange={e => setPoints({ ...points, label: e.target.value })}
            className="h-11 rounded-xl border bg-background px-3 font-normal" />
        </label>
        <p className="text-xs text-muted-foreground">Saved stops are shared with your assigned instructor. Leave drop-off unset to return to pickup.</p>
        {message && <p role="alert" className="text-bad">{message}</p>}
        <div className="flex gap-2">
          <button disabled={busy} className="h-11 flex-1 rounded-full bg-primary text-sm font-medium text-primary-foreground disabled:opacity-60">
            {busy ? "Saving…" : "Save stops"}
          </button>
          <button type="button" disabled={busy} onClick={() => dialog.current?.close()}
            className="h-11 rounded-full border px-5 text-sm">Cancel</button>
        </div>
      </form>}
    </dialog>
  </>;
}
