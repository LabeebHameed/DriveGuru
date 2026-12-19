"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CarFront, CircleUserRound, House, Timer, X } from "lucide-react";
import { VehicleScan, FleetPanel, Refresh } from "@/features/fleet/controls";
import { notifyPickup, run } from "@/features/fleet/actions";
import type { Fleet, Command } from "@/features/fleet/store";
import { useTrip } from "@/features/instructor/use-trip";
import { Logo } from "@/components/logo";
import { ServiceWorkerRegister } from "@/components/shell/sw-register";
import { logout } from "@/app/login/actions";
import { RouteMap, stops } from "@/features/instructor/route-map";

const tabs = [["Home", House], ["Vehicle", CarFront], ["Profile", CircleUserRound]] as const;
type Lesson = { id: string; name: string; type: string; status: string; minutes: number; time: string };

export function Home({ profile, date, lessons, fleet, attendance }: {
  profile: { name: string; email: string };
  date: string;
  lessons: Lesson[];
  fleet: Fleet;
  attendance: (id: string, absent: boolean) => Promise<boolean>;
}) {
  const preview = profile.email.endsWith("@driveguru.test");
  const [demo, setDemo] = useState(preview && !fleet.cars.some(c=>c.mine));
  const params = useSearchParams();
  const [tab, setTab] = useState(params.get("tab")==="vehicle"?"Vehicle":"Home");
  const [absent, setAbsent] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [details, setDetails] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  let start = 8 * 60;
  const rows: Lesson[] = demo ? stops.map(([name, type]) => {
    const minutes = type === "Regular" ? 45 : 60;
    const time = `${Math.floor(start / 60)}:${String(start % 60).padStart(2, "0")} am`;
    start += minutes;
    return { name, type, id: name, minutes, time, status: absent.includes(name) ? "no_show" : "scheduled" };
  }) : lessons;
  const [notice,setNotice] = useState("");
  const vehicle = fleet.cars.find(c=>c.mine);
  const { rides, active, clock, update, ready, reset } = useTrip("trip:" + profile.email + ":" + date + ":" + demo + ":" + vehicle?.since);

  const road = vehicle?.label==="On road";
  const live = fleet.riders.find(r=>r.driving && !r.finished);
  const driver = demo && road ? rows.find(s=>s.id===active) : undefined;
  async function manage(cmd:Command,id:string) {
    if (!vehicle) return;
    setBusy(true);
    try {
      const message = await run(cmd,vehicle.id,vehicle.since,id);
      setNotice(message);
      if (!message) dialog.current?.close();
    } catch { setNotice("Connection lost. Refresh to check the trip."); } finally { setBusy(false); }
  }
  function status(s: Lesson) {
    if (!demo) {
      const r = fleet.riders.find(r=>r.id===s.id);
      if (r) return r.finished?"Finished":r.driving?"Driving":r.confirmed?"Picked up":"Confirm pickup";
      return s.status==="scheduled"?"Waiting":s.status==="no_show"?"Absent":s.status;
    }
    if (s.status === "no_show") return "Absent";
    if (s.status !== "scheduled") return s.status;
    return rides[s.id]?.state ?? "Waiting";
  }
  const remaining = rows.reduce((sum, row) =>
    sum + (["Waiting", "Confirm pickup", "Picked up"].includes(status(row)) ? row.minutes : 0), 0);
  const current = rows[index];
  const missing = current?.status === "no_show";
  const state = current && status(current);
  function change(next: Parameters<typeof update>[1]) {
    if (!current) return;
    if (!demo) {
      void manage(next==="Driving"?"start":next==="Finished"?"finish":"drop",current.id);
      return;
    }
    update(current.id, next, current.minutes);
    dialog.current?.close();
  }
  function open(i: number) {
    setNotice("");
    setIndex(i);
    setDetails(false);
    setError(false);
    dialog.current?.showModal();
  }
  async function toggle() {
    if (!current) return;
    setBusy(true);
    try {
      if (demo) setAbsent(missing ? absent.filter(n => n !== current.id) : [...absent, current.id]);
      else if (!await attendance(current.id, !missing)) return setError(true);
      dialog.current?.close();
    } catch { setError(true); }
    finally { setBusy(false); }
  }

  return (
    <div className="mx-auto min-h-svh max-w-md px-4 pb-20 [@media(max-height:730px)]:max-w-[370px]">
      <ServiceWorkerRegister /><Refresh/>
      <header className="flex h-12 min-[731px]:h-14 items-center justify-between">
        <Logo /><span className="text-sm text-muted-foreground">{date}</span>
      </header>
      <main>
        <div className="mb-2 flex items-center justify-between">
          <h1 className="text-2xl font-semibold tracking-tight">{tab === "Home" ? "Today’s route" : tab}</h1>
          {tab==="Vehicle" && <VehicleScan disabled={!!vehicle}/>}
          {preview && tab === "Home" &&
            <div className="flex rounded-full border bg-card p-1 text-xs font-medium">
              {["Demo", "My lessons"].map((label, i) =>
                <button key={label} aria-pressed={demo === !i} disabled={!!driver && demo !== !i} onClick={() => setDemo(!i)}
                  className="rounded-full px-3 py-2 aria-pressed:bg-primary aria-pressed:text-primary-foreground">{label}</button>)}
            </div>}
        </div>
        {notice && <p role="alert" className="mb-2 text-sm">{notice}</p>}
        {tab === "Home" &&
          <div className="mb-2 flex items-center gap-2 text-xs">
            <CarFront size={17} className="text-primary"/>
            <span>Assigned vehicle</span>
            <b>{vehicle ? vehicle.name + " · " + vehicle.reg+" · "+vehicle.label : "Scan in Vehicle"}</b>
          </div>}
        {fleet.riders.map(r=><div key={r.id} className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3 text-sm">
          <strong>{r.name}</strong>
          {!r.confirmed ? <><span>Present in vehicle?</span>
            <button disabled={busy} className="font-medium text-primary" onClick={()=>manage("confirm",r.id)}>Confirm pickup</button>
            <button disabled={busy} onClick={()=>manage("reject",r.id)}>Reject</button></> :
          r.driving && !r.finished ? <><Countdown start={r.driving} minutes={r.minutes}/>
            <button disabled={busy} onClick={()=>manage("finish",r.id)}>End session</button></> :
          <>{!r.finished && <button disabled={busy||!!live||!!driver} onClick={()=>manage("start",r.id)}>Start driving · {r.minutes} min</button>}
            <button disabled={busy} onClick={()=>manage("drop",r.id)}>Mark dropped off</button></>}
        </div>)}
        {driver && <button className="mb-2 flex w-full justify-between rounded-xl bg-primary px-4 py-3 font-semibold text-primary-foreground" onClick={() => open(rows.indexOf(driver))}>
          <span>{driver.name} · {clock === "00:00" ? "Time’s up" : "Driving"}</span><span className="tabular-nums">{clock}</span>
        </button>}
        {tab === "Home" && <>
          {demo ? <RouteMap open={open}/> : <p className="rounded-xl border bg-card p-5">Route and pickup locations unavailable.</p>}
          <div className="mt-2 mb-2 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Students</h2>
            <button className="flex items-center gap-1 py-2 text-xs font-medium text-primary"
              onClick={() => document.getElementById("sessions")?.scrollIntoView({block:"start"})}>
              <Timer size={15}/> Sessions ({rows.length}) ↓
            </button>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {rows.map((s, i) => (
              <button key={s.id} onClick={() => open(i)}
                className="relative flex min-h-[70px] w-[calc((100%-1rem)/3)] flex-col items-center justify-center gap-1 rounded-xl border bg-card px-1 pt-1 pb-6 shadow-xs hover:border-primary min-[390px]:flex-row min-[390px]:gap-2 min-[390px]:text-left">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary">{i+1}</span>
                <span className="min-w-0"><strong className="block truncate text-sm font-semibold">{s.name}</strong>
                  <span className="block text-[11px] text-muted-foreground">{s.type}</span></span>
                <span className={"absolute inset-x-0 bottom-0 rounded-b-xl py-0.5 text-center text-[11px] font-medium " +
                  (status(s) === "Waiting" ? "bg-amber-100 text-amber-900" : status(s) === "Driving" ? "bg-primary text-primary-foreground" :
                   status(s) === "Picked up" ? "bg-emerald-100 text-emerald-900" : "bg-muted")}>{status(s)}</span>
              </button>
            ))}
          </div>
          <section id="sessions" className="mt-5 scroll-mt-3" aria-labelledby="schedule-title">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="schedule-title" className="text-lg font-semibold">Today’s sessions</h2>
              {rows.length > 0 && <span className="text-xs text-muted-foreground">{remaining} min queued</span>}
            </div>
            {!rows.length ? <p>No lessons today.</p> : <ol className="divide-y rounded-2xl border bg-card">
              {rows.map((s, i) => (
                <li key={s.id}>
                  <button onClick={() => open(i)} className="flex w-full items-center gap-3 px-3 py-3 text-left text-sm hover:bg-primary/5">
                    <span className="w-16 shrink-0 font-medium tabular-nums">{s.time}</span>
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate font-semibold">{s.name}</strong>
                      <span className="text-xs text-muted-foreground">{s.type} · {s.minutes} min</span>
                    </span>
                    <span className="text-xs font-medium text-primary">{status(s)}</span>
                  </button>
                </li>
              ))}
            </ol>}
            {demo && !active && <button className="mt-2 py-2 text-sm text-primary" onClick={() => { reset(); setAbsent([]); }}>Reset demo trip</button>}
          </section>
        </>}
        {tab==="Vehicle" && <FleetPanel fleet={fleet} blocked={!!driver}/>}
        {tab === "Profile" && <form action={logout} className="rounded-xl border bg-card p-5">
          <strong>{profile.name}</strong><p>{profile.email}</p><button className="mt-5 font-medium text-primary">Sign out</button>
        </form>}
      </main>
      <nav className="fixed z-10 inset-x-0 bottom-0 mx-auto flex max-w-md rounded-t-2xl border bg-card shadow-[0_-4px_20px_#0000000a] pb-[env(safe-area-inset-bottom)]">
        {tabs.map(([name, Icon]) => <button key={name} aria-current={name === tab ? "page" : undefined}
          onClick={() => { setTab(name); window.scrollTo(0,0); }} className="flex flex-1 flex-col items-center gap-1 py-2 text-xs font-medium text-muted-foreground aria-current:text-primary">
          <span className={name === tab ? "rounded-full bg-primary/10 px-4 py-1" : "py-1"}><Icon size={21}/></span>{name}
        </button>)}
      </nav>
      <dialog ref={dialog} aria-label="Student options" className="m-auto w-[90%] max-w-sm rounded-2xl bg-card p-5 text-foreground backdrop:bg-black/40">
        {current && <>
          <div className="flex items-center justify-between"><h2 className="text-xl font-semibold">{current.name}</h2>
            <button aria-label="Close" onClick={() => dialog.current?.close()} className="p-2"><X size={20}/></button></div>
          <p className="mb-4 text-sm">{demo && "Demo · "}{current.type} · {current.time} · {current.minutes} min · {state}</p>
          <div className="mb-2 grid gap-2 [&_button]:rounded-xl [&_button]:border [&_button]:p-3 [&_button]:font-medium">
            {ready && state === "Waiting" && <>
              {!road ? <p>Scan an available vehicle in the Vehicle tab first.</p> : demo ?
                <button disabled={!!fleet.riders.length || rows.filter(s=>["Picked up","Driving","Finished"].includes(status(s))).length >= (vehicle?.capacity??0)}
                  onClick={()=>change("Picked up")}>Simulate pickup · Demo</button> : <button disabled={busy} onClick={async()=>{
                  setBusy(true);
                  try {
                    const sent = await notifyPickup(current.id,vehicle!.id);
                    setNotice(sent ? "Arrival sent. Ask the student to scan the vehicle sticker." : "Check the assignment or pending invitation.");
                  } finally { setBusy(false); }
                }}>Notify student of arrival</button>}
            </>}
            {state === "Picked up" && <button disabled={!road||busy||!!live||!!driver} onClick={() => change("Driving")}>
              {live||driver ? "Finish the active session first" : "Start driving · " + current.minutes + " min"}</button>}
            {state === "Driving" && <button onClick={() => change("Finished")}>End session {demo && clock}</button>}
            {(state === "Picked up" || state === "Finished") && <button onClick={() => change("Dropped off")}>Mark dropped off</button>}
          </div>
          {details && <div className="mb-3 rounded-xl bg-muted p-3 text-sm">
            <p>Pickup · {demo ? stops[index]?.[2] : "Unavailable"}</p>
            <p>Drop-off · {demo ? stops[index]?.[3] : "Unavailable"}</p>
            <p>Status · {state}</p>
          </div>}
          <button className="w-full rounded-xl bg-primary p-3 text-primary-foreground" aria-expanded={details} onClick={() => setDetails(!details)}>{details ? "Hide details" : "Show details"}</button>
          {(missing || state === "Waiting") && <button disabled={busy} className="mt-2 w-full rounded-xl border p-3" onClick={toggle}>{missing ? "Undo absence" : "Mark as absent"}</button>}
          {notice && <p role="alert">{notice}</p>}
          {error && <p role="alert">Couldn’t save attendance. Refresh and try again.</p>}
        </>}
      </dialog>
    </div>
  );
}


function Countdown({start,minutes}:{start:Date;minutes:number}) {
  const [text,setText] = useState("Driving");
  useEffect(()=>{
    function tick() {
      const left = Math.ceil((start.getTime()+minutes*60000-Date.now())/1000);
      setText(left<=0?"Time’s up":Math.floor(left/60)+":"+String(left%60).padStart(2,"0"));
    }
    tick();
    const id=setInterval(tick,1000);
    return ()=>clearInterval(id);
  },[start,minutes]);
  return <span className="tabular-nums">{text}</span>;
}
