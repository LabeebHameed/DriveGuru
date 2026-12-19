"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, LocateFixed, ScanLine } from "lucide-react";
import { MapView } from "@/components/map/map-view";
import { initials } from "@/features/instructor/route-view";
import type { RouteMapData } from "@/features/instructor/route-data";
import type { Stops } from "@/features/fleet/route-map";
import { routeLayers, type MapStop } from "./route-card";
import { learnerGlance, type Glance } from "./actions";

export type Lesson = { stops: Stops | null; id: string; name: string; vehicleType: string; type: string; status: string; minutes: number; time: string; noted: boolean };

const primary = "min-h-11 flex-1 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-50";
const quiet = "min-h-11 rounded-full border bg-card px-5 text-sm font-medium disabled:opacity-50";
const absentBtn = "min-h-11 rounded-full bg-bad-tint px-[18px] text-[13px] font-medium text-bad disabled:opacity-50";

const chip: Record<string, string> = {
  Waiting: "bg-warn-tint text-warn", "Picked up": "bg-accent-tint text-primary", Driving: "bg-foreground text-background",
  Finished: "bg-accent-tint text-primary", Absent: "bg-bad-tint text-bad",
};

/** Bottom sheet over a full-height map for one student: where to collect them and what to do next. */
export function PickupSheet({ dark, row, number, total, state, data, stops, regNumber, road, matches, live, busy, rider, notice, error, onClose, onNotify, onWatch, onCommand, onAbsent, onNotes }: {
  dark: boolean; row: Lesson; number: number; total: number; state: string;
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
  /** Open the rating sheet for this lesson. */
  onNotes: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [fitRequest, refit] = useState(0);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  const [glance, setGlance] = useState<{ id: string; data: Glance | null } | null>(null);
  useEffect(() => {
    let live = true;
    learnerGlance(row.id).then((data) => { if (live) setGlance({ id: row.id, data }); }).catch(() => { if (live) setGlance({ id: row.id, data: null }); });
    return () => { live = false; };
  }, [row.id]);
  const progress = glance?.id === row.id ? glance.data : null;

  const mine = stops.find((s) => s.id === row.id);
  const layers = routeLayers(data, mine ? [mine] : [], row.id, dark);
  const same = row.stops && row.stops.pickup[0] === row.stops.drop[0] && row.stops.pickup[1] === row.stops.drop[1];
  if (row.stops && !same) {
    layers.markers.push({ id: "drop", shape: "pill", label: "Drop-off", color: "#151515",
      lng: row.stops.drop[0], lat: row.stops.drop[1] });
  }
  const ready = road && matches;

  return (
    <dialog ref={dialog} aria-label="Student options" className="pickup-view bg-muted"
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <div className="pickup-map">
        {mine ? <MapView theme={dark ? "dark" : "light"} className="h-full rounded-none ring-0"
          focusMarker={row.id} controls={false} markers={layers.markers} lines={layers.lines}
          fitRequest={fitRequest} fitKey={row.id}/> :
          <p className="grid h-full place-items-center text-sm text-muted-foreground">Pickup location unavailable</p>}
        <button aria-label="Close" onClick={onClose} className="absolute top-3 left-3 rounded-full bg-card shadow-sm"><ChevronLeft size={18}/></button>
        <span className="absolute top-3 left-1/2 flex h-10 -translate-x-1/2 items-center rounded-full bg-card px-4 text-xs font-medium">
          Stop {number} of {total}
        </span>
        {mine && <button type="button" aria-label="Recentre on pickup" onClick={() => refit(value => value + 1)}
          className="absolute top-3 right-3 grid size-11 place-items-center rounded-full bg-card shadow-sm"><LocateFixed size={18}/></button>}
      </div>
      <section className="flex flex-col gap-3 bg-card p-4 wrap-anywhere">
        <div className="flex items-center gap-3">
          <div className="grid size-12 place-items-center rounded-full bg-muted font-semibold">{initials(row.name)}</div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[17px] font-semibold tracking-tight">{row.name}</div>
            <div className="text-xs text-muted-foreground">{row.time} · {row.minutes} min · {row.type}</div>
          </div>
          <span className={"flex h-[22px] items-center rounded-full px-[9px] text-xs font-medium " + (chip[state] ?? "bg-muted")}>{state}</span>
        </div>
        <div className="pickup-addresses flex flex-col gap-2.5 rounded-[18px] bg-background px-3.5 py-3">
          <div className="flex items-start gap-2.5"><span className="mt-1 size-2 shrink-0 rounded-full border-2 border-primary" />
            <div><div className="text-xs text-muted-foreground">Pickup</div><div className="font-medium">{row.stops?.label ?? "Pickup not set"}</div></div></div>
          <div className="flex items-start gap-2.5"><span className="mt-1 size-2 shrink-0 rounded-[2px] bg-foreground" />
            <div><div className="text-xs text-muted-foreground">Drop-off</div><div className="font-medium">{!row.stops ? "Not set" : same ? "Same as pickup" : "Pinned on the map"}</div></div></div>
        </div>

        {progress && <div aria-label="Learner progress" className="flex flex-col gap-1 rounded-[18px] bg-background px-3.5 py-3 text-[13px]">
          <div className="flex items-center justify-between"><span className="text-[11px] text-muted-foreground">Progress</span>
            <span className="font-medium tabular-nums">{progress.done}{progress.total === null ? "" : ` of ${progress.total}`} lessons done</span></div>
          <div className="font-medium">{progress.needsWork}</div>
          {progress.lastRemark && <p className="line-clamp-2 text-[12px] text-muted-foreground">Last lesson: “{progress.lastRemark}”</p>}
        </div>}

        {state === "Waiting" && <>
          {!road ? <p className="rounded-2xl bg-warn-tint px-3.5 py-3 text-sm text-warn">Scan an available vehicle in the Vehicle tab first.</p>
            : !matches ? <p className="rounded-2xl bg-warn-tint px-3.5 py-3 text-sm text-warn">Choose a vehicle matching this course.</p> : null}
          {ready && <div className="grid gap-2">
            {row.stops && <button disabled={busy} className={quiet} onClick={onWatch}>Auto-alert within 300 m using GPS</button>}
            <button disabled={busy} className={quiet} onClick={() => onNotify(false)}>Send nearby alert now</button>
          </div>}
          <div className="flex gap-2">
            {ready && <button disabled={busy} className={primary} onClick={() => onNotify(true)}>Send arrival alert</button>}
            <button disabled={busy} className={absentBtn + (ready ? "" : " flex-1")} onClick={() => onAbsent(true)}>Mark absent</button>
          </div>
          <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><ScanLine size={13} aria-hidden="true" />The student scans the vehicle QR code to check in.</p>
        </>}
        {state === "Picked up" && <div className="flex gap-2">
          <button disabled={!road || busy || live} className={primary} onClick={() => onCommand("start")}>{live ? "Finish the active session first" : `Start driving · ${row.minutes} min`}</button>
          <button disabled={busy || !rider} className={quiet} onClick={() => onCommand("drop")}>Mark dropped off</button>
        </div>}
        {state === "Driving" && <button disabled={busy} className={primary + " flex-none"} onClick={() => onCommand("finish")}>End session</button>}
        {state === "Finished" && <div className="flex gap-2">
          {rider && <button disabled={busy} className={primary} onClick={() => onCommand("drop")}>Mark dropped off</button>}
          <button disabled={busy} className={(rider ? quiet : primary)} onClick={onNotes}>{row.noted ? "Edit notes" : "Add notes"}</button>
        </div>}
        {state === "Absent" && <button disabled={busy} className={quiet} onClick={() => onAbsent(false)}>Undo absence</button>}
        {regNumber && state !== "Absent" && <p className="text-center text-xs text-muted-foreground">Vehicle · {regNumber}</p>}
        {notice && <p role="alert" className="text-sm">{notice}</p>}
        {error && <p role="alert" className="text-sm text-bad">Couldn’t save attendance. Refresh and try again.</p>}
      </section>
    </dialog>
  );
}
