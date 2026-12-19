"use client";

import { useEffect } from "react";
import { ChevronLeft, ScanLine } from "lucide-react";
import { MapView } from "@/components/map/map-view";
import { initials } from "@/features/instructor/route-view";
import type { RouteMapData } from "@/features/instructor/route-data";
import type { Stops } from "@/features/fleet/route-map";
import { routeLayers, type MapStop } from "./route-card";

export type Lesson = { stops: Stops | null; id: string; name: string; vehicleType: string; type: string; status: string; minutes: number; time: string };

const primary = "h-[50px] flex-1 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50";
const quiet = "h-[50px] rounded-full border bg-card px-5 text-sm font-medium disabled:opacity-50";
const absentBtn = "h-[50px] rounded-full bg-bad-tint px-[18px] text-[13px] font-medium text-bad disabled:opacity-50";

const chip: Record<string, string> = {
  Waiting: "bg-warn-tint text-warn", "Picked up": "bg-accent-tint text-primary", Driving: "bg-foreground text-background",
  Finished: "bg-accent-tint text-primary", Absent: "bg-bad-tint text-bad",
};

/** Bottom sheet over a full-height map for one student: where to collect them and what to do next. */
export function PickupSheet({ row, number, total, state, data, stops, regNumber, road, matches, live, busy, rider, notice, error, onClose, onNotify, onWatch, onCommand, onAbsent }: {
  row: Lesson; number: number; total: number; state: string;
  data: RouteMapData; stops: MapStop[];
  regNumber?: string;
  /** The instructor has a vehicle on the road. */
  road: boolean;
  /** That vehicle matches the lesson's course. */
  matches: boolean;
  /** Another student is already driving. */
  live: boolean;
  busy: boolean;
  /** The student has a check-in row for this lesson (needed to drop off). */
  rider: boolean;
  notice: string; error: boolean;
  onClose: () => void;
  onNotify: (arrived: boolean) => void;
  onWatch: () => void;
  onCommand: (cmd: "start" | "finish" | "drop") => void;
  onAbsent: (absent: boolean) => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const mine = stops.find((s) => s.id === row.id);
  const layers = routeLayers(data, mine ? [mine] : [], row.id);
  const same = row.stops && row.stops.pickup[0] === row.stops.drop[0] && row.stops.pickup[1] === row.stops.drop[1];
  const first = row.name.split(" ")[0]!;
  const ready = road && matches;

  return (
    <div role="dialog" aria-modal="true" aria-label="Student options" className="fixed inset-0 z-30 bg-muted">
      <MapView className="absolute inset-0 h-full rounded-none ring-0" controls={false} markers={layers.markers} lines={layers.lines} fitKey={row.id} />
      <button aria-label="Close" onClick={onClose} className="absolute top-3.5 left-3.5 grid size-10 place-items-center rounded-full bg-card shadow-sm"><ChevronLeft size={18} /></button>
      <div className="absolute top-5 left-1/2 flex h-7 -translate-x-1/2 items-center gap-1.5 rounded-full bg-card px-3 text-xs font-medium shadow-sm">
        <span className="size-[7px] rounded-full bg-primary" />Stop {number} of {total}
      </div>
      <section className="absolute inset-x-0 bottom-0 mx-auto flex max-w-md flex-col gap-3.5 rounded-t-[30px] bg-card px-[18px] pt-2.5 pb-7 shadow-[0_-12px_40px_-16px_rgb(0_0_0/0.3)]">
        <div className="h-1 w-10 self-center rounded-full bg-border" />
        <div className="flex items-center gap-3">
          <div className="grid size-12 place-items-center rounded-full bg-muted font-semibold">{initials(row.name)}</div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[17px] font-semibold tracking-tight">{row.name}</div>
            <div className="text-[11px] text-muted-foreground">Stop {number} · {row.time} · {row.minutes} min · {row.type}</div>
          </div>
          <span className={"flex h-[22px] items-center rounded-full px-[9px] text-[11px] font-medium " + (chip[state] ?? "bg-muted")}>{state}</span>
        </div>
        <div className="flex flex-col gap-2.5 rounded-[18px] bg-background px-3.5 py-3">
          <div className="flex items-start gap-2.5"><span className="mt-1 size-2 shrink-0 rounded-full border-2 border-primary" />
            <div><div className="text-[11px] text-muted-foreground">Pickup</div><div className="font-medium">{row.stops?.label ?? "Pickup not set"}</div></div></div>
          <div className="flex items-start gap-2.5"><span className="mt-1 size-2 shrink-0 rounded-[2px] bg-foreground" />
            <div><div className="text-[11px] text-muted-foreground">Drop-off</div><div className="font-medium">{!row.stops ? "Not set" : same ? "Same as pickup" : "Pinned on the map"}</div></div></div>
        </div>

        {state === "Waiting" && <>
          {!road ? <p className="rounded-2xl bg-warn-tint px-3.5 py-3 text-sm text-warn">Scan an available vehicle in the Vehicle tab first.</p>
            : !matches ? <p className="rounded-2xl bg-warn-tint px-3.5 py-3 text-sm text-warn">Choose a vehicle matching this course.</p> : null}
          {ready && <div className="grid gap-2">
            {row.stops && <button disabled={busy} className={quiet} onClick={onWatch}>Auto-alert within 300 m · Use GPS</button>}
            <button disabled={busy} className={quiet} onClick={() => onNotify(false)}>Send nearby alert now</button>
          </div>}
          <div className="flex gap-2">
            {ready && <button disabled={busy} className={primary} onClick={() => onNotify(true)}>Notify {first} you’ve arrived</button>}
            <button disabled={busy} className={absentBtn + (ready ? "" : " flex-1")} onClick={() => onAbsent(true)}>Mark absent</button>
          </div>
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-muted-foreground"><ScanLine size={13} aria-hidden="true" />{first} boards by scanning the car’s QR, no check-in needed.</p>
        </>}
        {state === "Picked up" && <div className="flex gap-2">
          <button disabled={!road || busy || live} className={primary} onClick={() => onCommand("start")}>{live ? "Finish the active session first" : `Start driving · ${row.minutes} min`}</button>
          <button disabled={busy || !rider} className={quiet} onClick={() => onCommand("drop")}>Mark dropped off</button>
        </div>}
        {state === "Driving" && <button disabled={busy} className={primary + " flex-none"} onClick={() => onCommand("finish")}>End session</button>}
        {state === "Finished" && rider && <button disabled={busy} className={primary + " flex-none"} onClick={() => onCommand("drop")}>Mark dropped off</button>}
        {state === "Absent" && <button disabled={busy} className={quiet} onClick={() => onAbsent(false)}>Undo absence</button>}
        {regNumber && state !== "Absent" && <p className="text-center text-[11px] text-muted-foreground">Vehicle · {regNumber}</p>}
        {notice && <p role="alert" className="text-sm">{notice}</p>}
        {error && <p role="alert" className="text-sm text-bad">Couldn’t save attendance. Refresh and try again.</p>}
      </section>
    </div>
  );
}
