"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronRight, Search, ScanLine, X } from "lucide-react";
import { VehiclePortrait } from "./vehicle-portrait";
import { Status, VehicleSummary } from "./vehicle-summary";
import { Scanner } from "./scanner";
import { instructorRevision, run } from "./actions";
import type { Fleet } from "./store";
import type { Papers } from "@/features/instructor/papers-query";

const primary = "flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground disabled:opacity-50";
const secondary = "flex h-9 items-center rounded-full border bg-card px-4 text-xs font-medium disabled:opacity-50";

export function Refresh() {
  const router = useRouter();
  useEffect(() => {
    let previous: string | undefined;
    let pending = false;
    let disposed = false;
    async function refresh() {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const revision = await instructorRevision();
        if (disposed) return;
        if (previous !== undefined && previous !== revision) router.refresh();
        previous = revision;
      } catch {
        // Keep the current dashboard visible and retry on the next tick.
      } finally {
        pending = false;
      }
    }
    void refresh();
    const timer = setInterval(refresh, 5000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      disposed = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  },[router]);
  return null;
}

function VehicleScan() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open,setOpen] = useState(false);
  const [busy,start] = useTransition();
  const [error,setError] = useState("");
  return <>
    <button aria-haspopup="dialog" disabled={busy} className={primary}
      onClick={() => { setOpen(true); setError(""); dialog.current?.showModal(); }}>
      <ScanLine size={18} aria-hidden="true"/>Scan QR
    </button>
    <dialog ref={dialog} aria-label="Scan vehicle QR" onClose={()=>setOpen(false)} className="m-auto w-[90%] max-w-sm rounded-[28px] bg-card p-5 text-foreground backdrop:bg-black/50">
      <div className="mb-3 flex items-center justify-between"><strong>Scan vehicle QR</strong>
        <button aria-label="Close scanner" className="rounded-full bg-muted" onClick={()=>dialog.current?.close()}><X/></button></div>
      {open && <Scanner accept={code=>{
        setOpen(false);
        start(async()=>{
          try {
            const message = await run("scan",code);
            if (!message) dialog.current?.close();
            else setError(message);
          } catch { setError("Connection lost. Check your assignment before retrying."); }
        });
      }}/>}
      {busy && <p>Checking vehicle…</p>}
      {error && <><p role="alert" className="mb-3">{error}</p><button className={secondary} onClick={()=>{setError("");setOpen(true);}}>Scan again</button></>}
    </dialog>
  </>;
}

export function FleetPanel({ fleet, blocked, papers }: { fleet: Fleet; blocked: boolean; papers: Papers | null }) {
  const { cars, riders } = fleet;
  const car = cars.find(vehicle => vehicle.mine);
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [query, setQuery] = useState("");
  const confirmReturn = useRef<HTMLDialogElement>(null);
  const onboard = riders.filter(r => r.confirmed).length;
  const available = cars.filter(vehicle => vehicle.label === "Available");
  const normalize = (text: string) => text.toLowerCase().replaceAll(/\s/g, "");
  const shown = (availableOnly ? available : cars)
    .filter(vehicle => normalize(vehicle.name + vehicle.reg).includes(normalize(query)))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  function release() {
    if (!car) return;
    start(async () => {
      try {
        setError(await run("cancel", car.id, car.since));
      } catch {
        setError("Couldn’t return the vehicle. Check your connection and try again.");
      }
      confirmReturn.current?.close();
    });
  }

  return <>
    <div className="route-heading">
      <h1>My vehicle</h1>
      {car && <button aria-haspopup="dialog" className="return-car" disabled={busy || blocked || onboard > 0}
        onClick={() => confirmReturn.current?.showModal()}>Return vehicle</button>}
    </div>
    <div className="fleet-layout">
      <div className="grid min-w-0 gap-3">
        {car ? <>
          <VehicleSummary vehicle={car} papers={papers?.vehicleId === car.id ? papers.items : undefined} onboard={onboard} details/>
          {(blocked || onboard > 0) && <p className="text-sm text-warn">End driving and drop off students before returning the vehicle.</p>}
          <dialog ref={confirmReturn} aria-labelledby="return-title" className="m-auto w-[min(90vw,24rem)] rounded-3xl bg-card p-5 backdrop:bg-black/60">
            <h2 id="return-title" className="text-lg font-semibold">Return {car.name}?</h2>
            <p className="my-4 text-sm text-muted-foreground">This ends your assignment and dismisses pending check-ins.
              {car.label === "In repair" && " The vehicle stays in repair until cleared by an admin."}</p>
            <div className="flex justify-end gap-2">
              <button className={secondary} disabled={busy} onClick={() => confirmReturn.current?.close()}>Cancel</button>
              <button className={primary} disabled={busy} onClick={release}>{busy ? "Returning…" : "Return vehicle"}</button>
            </div>
          </dialog>
        </> : <section className="panel grid justify-items-center gap-3 px-6 py-10 text-center">
          <ScanLine className="text-primary" size={38}/>
          <h2 className="text-lg font-semibold">Check out a vehicle</h2>
          <p className="mb-2 text-sm text-muted-foreground">Scan the QR sticker inside an available vehicle.</p>
          <VehicleScan/>
        </section>}
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      </div>
      <section className="panel fleet-directory">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold tracking-tight">School fleet</h2>
          <div className="fleet-switch" role="group" aria-label="Filter fleet">
            <button aria-pressed={!availableOnly} onClick={() => setAvailableOnly(false)}>All <span>{cars.length}</span></button>
            <button aria-pressed={availableOnly} onClick={() => setAvailableOnly(true)}>Available <span>{available.length}</span></button>
          </div>
        </div>
        <label className="fleet-search">
          <Search size={17}/>
          <input aria-label="Search fleet" type="search" value={query} onChange={event => setQuery(event.target.value)}
            placeholder="Model or registration"/>
        </label>
        {!shown.length && <p className="py-6 text-center text-sm text-muted-foreground">No matching vehicles.</p>}
        <ul className="divide-y">
          {shown.map(vehicle => <li key={vehicle.id}>
            <Link className="fleet-row" href={"/instructor/vehicle?id=" + vehicle.id}>
              <div className="vehicle-thumb"><VehiclePortrait type={vehicle.type} name={vehicle.name}/></div>
              <div className="min-w-0">
                <span className="block text-sm font-medium wrap-anywhere">{vehicle.name}</span>
                <span className="text-xs text-muted-foreground">{vehicle.reg}{vehicle.mine && " · Assigned to you"}</span>
              </div>
              <Status label={vehicle.label}/>
              <ChevronRight size={16} className="text-muted-foreground"/>
            </Link>
          </li>)}
        </ul>
      </section>
    </div>
  </>;
}
