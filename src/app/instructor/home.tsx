"use client";

import { useMapTheme } from "@/components/shell/driving-app";
import { CarFront, MapPin, NotebookPen, Search } from "lucide-react";
import { DriverCard } from "@/features/ratings/card";
import { useSearchParams } from "next/navigation";
import { nearPickup } from "@/features/fleet/nearby";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FleetPanel, Refresh } from "@/features/fleet/controls";
import { notifyPickup, run } from "@/features/fleet/actions";
import type { Fleet, Command } from "@/features/fleet/store";
import type { RouteMapData } from "@/features/instructor/route-data";
import type { Papers } from "@/features/instructor/papers-query";
import { hoursMinutes, type Point } from "@/features/instructor/route-view";
import { ServiceWorkerRegister } from "@/components/shell/sw-register";
import { cn } from "@/lib/utils";
import { LocationSharing } from "./location-sharing";
import { Header } from "./header";
import { DrivingNav } from "@/components/shell/driving-nav";
import { RouteCard, type MapStop, type StopTone } from "./route-card";
import { PickupSheet, type Lesson } from "./sheet";
import { NotesSheet } from "./notes-sheet";

const dark = "flex h-[34px] items-center rounded-full px-3.5 text-xs font-medium disabled:opacity-50";

export function Home({ profile, date, tomorrowDate, tomorrow, lessons, fleet, attendance, map, papers }: {
  profile: { name: string; email: string };
  date: string;
  tomorrowDate: string;
  lessons: Lesson[];
  tomorrow: Pick<Lesson, "id" | "name" | "time" | "stops">[];
  fleet: Fleet;
  attendance: (id: string, absent: boolean) => Promise<boolean>;
  map: { today: RouteMapData; tomorrow: RouteMapData };
  papers: Papers | null;
}) {
  const night = useMapTheme() === "dark";
  const params = useSearchParams();
  const tab = params.get("tab") === "vehicle" ? "Vehicle" : "Home";
  function setTab(next: "Home" | "Vehicle") {
    window.history.pushState(null, "", next === "Home" ? "/instructor" : "/instructor?tab=vehicle");
    window.scrollTo(0, 0);
  }
  const [selected, setSelected] = useState("");
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [preview, setPreview] = useState(false);
  const [notice, setNotice] = useState("");
  const [rating, setRating] = useState<{ id: string; name: string } | null>(null);
  const rows = lessons;
  const vehicle = fleet.cars.find(c => c.mine);
  const road = vehicle?.label === "On road";
  const [watching, watch] = useState("");
  const target = rows.find(s => s.id === watching && status(s) === "Waiting" && s.vehicleType === vehicle?.type);
  const pending = fleet.riders.find(r => !r.confirmed);
  const approval = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (pending?.id) approval.current?.showModal();
    else approval.current?.close();
  }, [pending?.id]);
  const live = fleet.riders.find(r => r.driving && !r.finished);

  async function manage(cmd: Command, id: string) {
    if (!vehicle) return;
    setBusy(true);
    try {
      const message = await run(cmd, vehicle.id, vehicle.since, id);
      setNotice(message);
      if (!message) setSheet(false);
    } catch { setNotice("Connection lost. Refresh to check the trip."); } finally { setBusy(false); }
  }
  function status(s: Lesson) {
    const r = fleet.riders.find(r => r.id === s.id);
    if (r) return r.finished ? "Finished" : r.driving ? "Driving" : r.confirmed ? "Picked up" : "Confirm pickup";
    return s.status === "scheduled" ? "Waiting" : s.status === "no_show" ? "Absent" : s.status === "completed" ? "Finished" : s.status;
  }
  const current = rows.find(s => s.id === selected);
  const state = current && status(current);
  const number = rows.findIndex(s => s.id === selected) + 1;

  // Riders waiting for the instructor to act on a check-in or the end of a session.
  const attention = fleet.riders.filter(r => r !== live);

  function open(id: string) {
    setNotice("");
    setSelected(id);
    setError(false);
    setSheet(true);
  }
  async function toggle(absent: boolean) {
    if (!current) return;
    setBusy(true);
    try {
      if (!await attendance(current.id, absent)) return setError(true);
      setSheet(false);
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  async function notify(arrived = true) {
    if (!current || !vehicle) return;
    setBusy(true);
    try {
      if (watching === current.id) watch("");
      const sent = await notifyPickup(current.id, vehicle.id, arrived);
      if (sent) setSheet(false);
      setNotice(sent && !arrived ? "Nearby alert sent to " + current.name : sent ? "Arrival sent. Ask the student to scan the vehicle sticker." : "Check the assignment or pending invitation.");
    } catch { setNotice("Could not send the alert. Check your connection and try again."); }
    finally { setBusy(false); }
  }

  const point = (id: string, stops: Lesson["stops"], data: RouteMapData): Point | undefined => data.pickups[id] ?? stops?.pickup;
  const tone = (s: Lesson): StopTone => { const t = status(s); return t === "Absent" ? "absent" : ["Finished", "Driving", "Picked up"].includes(t) ? "done" : "next"; };
  const stops: MapStop[] = rows.flatMap((s, i) => { const p = point(s.id, s.stops, map.today); return p ? [{ id: s.id, number: i + 1, point: p, tone: tone(s) }] : []; });
  const nextRow = rows.find(s => status(s) === "Waiting" && point(s.id, s.stops, map.today));
  const nextPoint = nextRow && point(nextRow.id, nextRow.stops, map.today);
  const tomorrowStops: MapStop[] = tomorrow.flatMap((s, i) => { const p = point(s.id, s.stops, map.tomorrow); return p ? [{ id: s.id, number: i + 1, point: p, tone: "next" as const }] : []; });

  const active = rows.filter(s => status(s) !== "Absent");
  const minutes = map.today.minutes ?? active.reduce((t, s) => t + s.minutes, 0);
  const tomorrowMinutes = map.tomorrow.minutes ?? 0;
  const liveIndex = live ? rows.findIndex(s => s.id === live.id) : -1;

  return (
    <>
      <ServiceWorkerRegister /><Refresh />
      <Header name={profile.name}>
        {tab === "Home" && <Link href="/instructor/learners" aria-label="Find a learner" title="Find a learner" className="grid size-[30px] place-items-center rounded-full border bg-card"><Search size={15} aria-hidden="true" /></Link>}
      </Header>
      {pending && <dialog ref={approval} aria-labelledby="approve-title" className="m-auto w-[90%] max-w-sm rounded-2xl bg-card p-5 text-foreground backdrop:bg-black/50">
        <h2 id="approve-title" className="text-xl font-semibold">Approve attendance?</h2>
        <p className="my-4 text-sm leading-relaxed text-muted-foreground"><strong className="text-foreground">{pending.name}</strong> scanned the QR code for {vehicle?.name} · {vehicle?.reg}. Only approve if the student is in the vehicle.</p>
        {notice && <p role="status" className="mb-2 text-sm">{notice}</p>}
        <div className="grid grid-cols-2 gap-3">
          <button disabled={busy} className="rounded-full border p-3 text-sm font-medium" onClick={()=>manage("reject",pending.id)}>Reject</button>
          <button disabled={busy} className="rounded-full bg-primary p-3 text-sm font-medium text-primary-foreground" onClick={()=>manage("confirm",pending.id)}>Approve</button>
        </div>
        <button className="mt-2 w-full p-2 text-sm" onClick={()=>approval.current?.close()}>Review later</button>
      </dialog>}
      <DrivingNav role="instructor" active={tab} onSelect={setTab} />
      <main>
        {road && vehicle.since && <LocationSharing key={vehicle.since} vehicleId={vehicle.id} assigned={vehicle.since} />}
        {target?.stops && vehicle && <NearbyAlert key={target.id} student={target} point={target.stops.pickup} vehicle={vehicle.id} stop={watch} report={setNotice}/>}

        {notice && !sheet && <p role="alert" className="mb-2 text-sm">{notice}</p>}
        {tab === "Home" && <>
          <div className="route-heading">
            <h1>My route</h1>
            <span>{preview ? tomorrowDate : date}</span>
          </div>
          <div className="route-tools">
            <div role="group" aria-label="Day" className="flex rounded-full bg-muted p-[3px]">
              {([["Today", rows.length, false], ["Tomorrow", tomorrow.length, true]] as const).map(([label, n, tomorrowTab]) =>
                <button key={label} aria-pressed={preview === tomorrowTab} onClick={() => setPreview(tomorrowTab)}
                  className={cn("flex h-[30px] items-center gap-1.5 rounded-full pr-1.5 pl-3 text-xs", preview === tomorrowTab ? "bg-card font-medium shadow-sm" : "text-ink-2")}>
                  {label}
                  <span className={cn("grid h-5 min-w-5 place-items-center rounded-full text-[10px]", preview === tomorrowTab ? "bg-accent-tint text-primary" : "bg-border")}>{n}</span>
                </button>)}
            </div>
            {!preview && vehicle && <button className="route-car" title={vehicle.name} aria-label={"View " + vehicle.name + " " + vehicle.reg} onClick={() => setTab("Vehicle")}><CarFront size={16}/><span>{vehicle.name}</span><span>{vehicle.reg}</span></button>}
          </div>

          {!preview && live && <section className="session-banner mt-2.5 flex items-center gap-3 rounded-[22px] bg-foreground py-3 pr-3 pl-3.5 text-background">
            <div className="grid size-[38px] place-items-center rounded-full bg-[#3fa574] text-xs font-semibold">{liveIndex >= 0 ? liveIndex + 1 : "•"}</div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{live.name} · Driving</div>
              <div className="text-[11px] text-[#c4c4bd]"><Countdown start={live.driving!} minutes={live.minutes} /> left of {live.minutes} min</div>
            </div>
            <button disabled={busy} className={dark + " bg-background text-foreground"} onClick={() => manage("finish", live.id)}>End session</button>
          </section>}

          {!preview && attention.map(r => {
            const n = rows.findIndex(s => s.id === r.id);
            return <section key={r.id} className="session-banner mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[22px] bg-foreground py-3 pr-3 pl-3.5 text-background">
              <div className="grid size-[38px] place-items-center rounded-full bg-white/15 text-xs font-semibold">{n >= 0 ? n + 1 : "•"}</div>
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{r.name}</div>
                <div className="text-[11px] text-[#c4c4bd]">{!r.confirmed ? "Present in vehicle?" : r.finished ? "Session finished" : "Picked up"}</div>
              </div>
              {!r.confirmed ? <>
                <button disabled={busy} className={dark + " bg-background text-foreground"} onClick={() => manage("confirm", r.id)}>Confirm pickup</button>
                <button disabled={busy} className={dark + " bg-white/15"} onClick={() => manage("reject", r.id)}>Reject</button>
              </> : <>
                {r.finished && <DriverCard lessonId={r.id} label="Rate session" />}
                {!r.finished && <button disabled={busy || !!live} className={dark + " bg-background text-foreground"} onClick={() => manage("start", r.id)}>Start driving · {r.minutes} min</button>}
                <button disabled={busy} className={dark + " bg-white/15"} onClick={() => manage("drop", r.id)}>Mark dropped off</button>
              </>}
            </section>;
          })}

          <div className="route-layout">
            <RouteCard key={preview ? "tomorrow" : "today"} dark={night}
              data={preview ? map.tomorrow : map.today}
              stops={preview ? tomorrowStops : stops}
              selected={preview ? undefined : nextRow?.id} next={preview ? undefined : nextPoint}
              label={preview ? `Tomorrow’s route${tomorrowMinutes ? " · " + hoursMinutes(tomorrowMinutes) : ""}`
                : `Today’s route${minutes ? " · " + hoursMinutes(minutes) : ""}`} />
            <section className="route-stops">
              <h2><MapPin size={18}/>Lesson stops <span>{preview ? tomorrow.length : rows.length}</span></h2>
          {!preview ? <>
            {!rows.length ? <p className="mt-3 text-center text-sm text-muted-foreground">No lessons today.</p> :
              <ol className="mt-2.5 rounded-3xl border bg-card p-1.5">
                {rows.map((s, i) => {
                  const t = status(s);
                  const body = <>
                    <span className={cn("grid size-[26px] shrink-0 place-items-center rounded-full text-[11px] font-semibold",
                      t === "Absent" ? "border-2 border-bad text-bad" : t === "Finished" ? "bg-primary text-primary-foreground" : t === "Driving" || t === "Picked up" ? "bg-foreground text-background" : "border-2 border-foreground")}>{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate font-medium", t === "Absent" && "text-muted-foreground line-through")}>{s.name}</span>
                      <span className="mt-1 block text-xs wrap-anywhere text-muted-foreground">{s.time} · {s.stops?.label ?? "Pickup not set"}</span>
                    </span>
                    {t === "Finished" ? (s.noted ? <Chip tone="ok">Rated</Chip> : <Chip tone="ok">Finished</Chip>) : t === "Driving" ? <Chip tone="dark">Driving</Chip> : t === "Absent" ? <Chip tone="bad">Absent</Chip>
                      : t === "Picked up" ? <Chip tone="ok">Picked up</Chip> : t === "Confirm pickup" ? <Chip tone="warn">Boarding</Chip>
                      : s.id === nextRow?.id ? <span className="flex h-7 items-center rounded-full bg-primary px-[11px] text-[11px] font-medium text-primary-foreground">Pick up</span>
                      : <span className="text-[11px] text-muted-foreground">{t === "Waiting" ? "Waiting" : t}</span>}
                  </>;
                  const base = "flex min-h-[46px] min-w-0 flex-1 items-center gap-2.5 rounded-[18px] px-2 text-left text-[13px]";
                  return <li key={s.id} data-next={s.id === nextRow?.id} className="flex items-center gap-1 pr-1">
                    {t === "Confirm pickup" ? <div className={base}>{body}</div> :
                      <button onClick={() => open(s.id)} className={cn(base, t === "Finished" && "opacity-60", (t === "Driving" || t === "Picked up") && "bg-background")}>{body}</button>}
                    <DriverCard lessonId={s.id} compact={t !== "Finished"} label={t === "Finished" ? "Rate" : "View stats for "+s.name} />
                    {t === "Finished" && <button aria-label={(s.noted ? "Edit lesson notes for " : "Add lesson notes for ") + s.name} title="Lesson notes" onClick={() => setRating({ id: s.id, name: s.name })}
                      className="grid size-10 shrink-0 place-items-center rounded-full bg-muted"><NotebookPen size={16} aria-hidden="true" /></button>}
                  </li>;
                })}
              </ol>}
          </> : <>
            {!tomorrow.length ? <p className="mt-3 text-center text-sm text-muted-foreground">No lessons tomorrow.</p> :
              <ol className="mt-2.5 rounded-3xl border bg-card p-1.5">
                {tomorrow.map((s, i) => <li key={s.id} className="flex min-h-[46px] items-center gap-2.5 rounded-[18px] px-2 text-[13px]">
                  <span className="grid size-[26px] shrink-0 place-items-center rounded-full border-2 border-foreground text-[11px] font-semibold">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{s.name}</span>
                    <span className="mt-1 block text-xs wrap-anywhere text-muted-foreground">{s.time} · {s.stops?.label ?? "Pickup not set"}</span>
                  </span>
                  <DriverCard lessonId={s.id} compact label={"View stats for "+s.name} />
                </li>)}
              </ol>}
          </>}
            </section>
          </div>
        </>}
        {tab === "Vehicle" && <FleetPanel fleet={fleet} blocked={false} papers={papers} />}
      </main>

      {sheet && current && state && state !== "Confirm pickup" && <PickupSheet row={current} number={number} total={rows.length} state={state}
        dark={night} data={map.today} stops={stops} regNumber={vehicle?.reg}
        road={!!road} matches={vehicle?.type === current.vehicleType} live={!!live} busy={busy}
        rider={fleet.riders.some(r => r.id === current.id)} notice={notice} error={error}
        onClose={() => setSheet(false)} onNotify={notify} onWatch={() => { watch(current.id); setSheet(false); }} onAbsent={toggle}
        onCommand={cmd => void manage(cmd, current.id)}
        onNotes={() => { setSheet(false); setRating({ id: current.id, name: current.name }); }} />}
      {rating && <NotesSheet lessonId={rating.id} name={rating.name} onClose={() => setRating(null)} onSaved={() => setRating(null)} />}

    </>
  );
}

function Chip({ tone, children }: { tone: "ok" | "dark" | "bad" | "warn"; children: React.ReactNode }) {
  return <span className={cn("flex h-5 items-center rounded-full px-2 text-[10px] font-medium",
    tone === "ok" && "bg-accent-tint text-primary", tone === "dark" && "bg-foreground text-background",
    tone === "bad" && "bg-bad-tint text-bad", tone === "warn" && "bg-warn-tint text-warn")}>{children}</span>;
}

function Countdown({ start, minutes }: { start: Date; minutes: number }) {
  const [text, setText] = useState("--:--");
  useEffect(() => {
    function tick() {
      const left = Math.ceil((start.getTime() + minutes * 60000 - Date.now()) / 1000);
      setText(left <= 0 ? "0:00" : Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0"));
    }
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [start, minutes]);
  return <span className="tabular-nums">{text}</span>;
}

function NearbyAlert({student, point, vehicle, stop, report}: {
  student: Lesson; point: NonNullable<Lesson["stops"]>["pickup"]; vehicle: string;
  stop: (id:string)=>void; report: (message:string)=>void;
}) {
  const {id, name} = student;
  const [lon, lat] = point;
  useEffect(() => {
    let active = true;
    let sent = false;
    function finish(message: string) {
      if (!active) return;
      stop("");
      report(message);
    }
    function failed() { finish("Location unavailable. Send a nearby alert manually."); }
    if (!navigator.geolocation) { failed(); return; }
    const token = navigator.geolocation.watchPosition(async position => {
      if (!active || sent || !nearPickup([lon, lat], position.coords)) return;
      sent = true;
      try {
        const ok = await notifyPickup(id, vehicle, false);
        finish(ok ? "Nearby alert sent to " + name + "." : "Check the assignment or pending invitation.");
      } catch { finish("Unable to notify " + name + ". Try sending manually."); }
    }, () => { if (!sent) failed(); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
    return () => { active = false; navigator.geolocation.clearWatch(token); };
  }, [id, name, vehicle, lon, lat, stop, report]);
  return <div role="status" className="mb-3 flex items-center justify-between rounded-xl bg-primary/10 p-3 text-sm">
    <span>GPS alert for {name} within 300 m. Keep this page open.</span>
    <button className="p-2 font-semibold" onClick={()=>stop("")}>Cancel</button>
  </div>;
}
