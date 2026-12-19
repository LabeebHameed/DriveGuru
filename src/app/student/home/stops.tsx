"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMapTheme } from "@/components/shell/driving-app";
import { X } from "lucide-react";
import type { lessons } from "@/db/schema";
import { MapView, type MapMarker } from "@/components/map/map-view";
import { cn } from "@/lib/utils";
import { saveStops } from "./save-stops";

type Stops = NonNullable<typeof lessons.$inferSelect.stops>;
type Field = "pickup" | "drop";

const names: Record<Field, string> = { pickup: "Pickup", drop: "Drop-off" };
const colors = {
  dark: { pickup: "#c5db51", drop: "#fa9656" },
  light: { pickup: "#17603f", drop: "#ba4e10" },
};

/** The "Edit stops" pill and the sheet where the learner drops pickup and drop-off pins on the map. */
export function LessonStops({ id, stops, locked }: { id: string; stops: Stops | null; locked: boolean }) {
  const theme = useMapTheme();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [field, choose] = useState<Field>("pickup");
  const [points, setPoints] = useState<Partial<Stops>>(stops ?? {});
  const [fitRequest, refit] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  // The map is only mounted while the sheet is open, so it is created at full size.
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  const markers = useMemo<MapMarker[]>(
    () => ([field === "pickup" ? "drop" : "pickup", field] as const).flatMap(key => {
      const point = points[key];
      return point ? [{ id: key, lng: point[0], lat: point[1], shape: "pin" as const, draggable: true, color: colors[theme][key], title: names[key] }] : [];
    }),
    [points, field, theme],
  );

  if (locked) return <span className="text-[11px] text-muted-foreground">Stops are locked</span>;

  function start() {
    const same = stops && stops.pickup[0] === stops.drop[0] && stops.pickup[1] === stops.drop[1];
    setPoints(same ? { pickup: stops.pickup, label: stops.label } : stops ?? {});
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
      className="inline-flex h-8 items-center justify-center rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground">
      {stops ? "Edit stops" : "Set stops"}
    </button>
    <dialog ref={dialog} aria-label="Pickup and drop-off" onClose={() => setOpen(false)}
      onCancel={event => { if (busy) event.preventDefault(); }}
      className="m-auto max-h-[92svh] w-[min(94vw,28rem)] overflow-y-auto rounded-3xl bg-card p-5 text-sm text-foreground shadow-xl backdrop:bg-black/50">
      {open && <form className="stop-editor grid gap-3" onSubmit={save}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{stops ? "Edit stops" : "Set stops"}</h2>
          <button type="button" disabled={busy} aria-label="Close" onClick={() => dialog.current?.close()}
            className="grid size-9 place-items-center rounded-full bg-muted"><X size={16} aria-hidden="true" /></button>
        </div>
        <div className="flex gap-2">{(["pickup", "drop"] as const).map(key =>
          <button type="button" key={key} aria-pressed={field === key} onClick={() => choose(key)}
            className={cn("h-9 flex-1 rounded-full border text-xs font-medium aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background")}>
            {names[key]} {points[key] ? "✓" : ""}
          </button>)}
        </div>
        <MapView key={theme} theme={theme} markers={markers} fit fitKey="stops" fitRequest={fitRequest} fitPadding={{ top: 58, right: 70, bottom: 44, left: 40 }} className="h-[clamp(175px,32dvh,320px)] rounded-2xl"
          onClick={p => setPoints(current => ({ ...current, [field]: [p.lng, p.lat] }))}
          onMarkerDrag={(key, p) => setPoints(current => ({ ...current, [key]: [p.lng, p.lat] }))} />
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <p>{point ? "Drag the pin or tap to move " + names[field].toLowerCase() + "." :
            field === "drop" ? "Drop-off matches pickup. Tap to change it." : "Tap the map to set pickup."}</p>
          {markers.length > 0 && <button type="button" onClick={() => refit(value => value + 1)}
            className="shrink-0 px-1 font-medium text-primary">Recentre</button>}
        </div>
        {field === "drop" && points.drop && <button type="button" className="rounded-full bg-muted text-sm"
          onClick={() => setPoints({ pickup: points.pickup, label: points.label })}>Use pickup for drop-off</button>}
        <label className="grid gap-1 font-medium">Pickup landmark
          <input required maxLength={100} placeholder="e.g. Main gate" value={points.label ?? ""}
            onChange={e => setPoints({ ...points, label: e.target.value })}
            className="h-11 rounded-xl border bg-background px-3 font-normal" />
        </label>
        <p className="text-xs text-muted-foreground">Your instructor can see these stops.</p>
        {message && <p role="alert" className="text-bad">{message}</p>}
        <div className="stop-actions flex gap-2">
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
