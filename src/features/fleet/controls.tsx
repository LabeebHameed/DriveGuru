"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { EllipsisVertical, CarFront, ScanLine, Bike, X } from "lucide-react";
import { Scanner } from "./scanner";
import { instructorRevision, run } from "./actions";
import type { Command, Fleet } from "./store";

const primary = "flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-medium text-primary-foreground disabled:opacity-50";
const secondary = "rounded-xl border bg-card px-3 py-2 text-sm font-medium disabled:opacity-50";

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

export function VehicleScan({disabled=false}:{disabled?:boolean}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open,setOpen] = useState(false);
  const [busy,start] = useTransition();
  const [error,setError] = useState("");
  return <>
    <button disabled={disabled || busy} className={primary} onClick={()=>{setOpen(true);setError("");dialog.current?.showModal();}}>
      <ScanLine size={18}/>Scan QR
    </button>
    <dialog ref={dialog} onClose={()=>setOpen(false)} className="m-auto w-[90%] max-w-sm rounded-2xl bg-card p-5 text-foreground backdrop:bg-black/50">
      <div className="mb-3 flex items-center justify-between"><strong>Scan vehicle QR</strong>
        <button aria-label="Close scanner" onClick={()=>dialog.current?.close()}><X/></button></div>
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

export function FleetPanel({fleet,blocked}:{fleet:Fleet;blocked:boolean}) {
  const {cars,riders} = fleet;
  const car = cars.find(c=>c.mine);
  const [busy,start] = useTransition();
  const [error,setError] = useState("");
  const [menu,setMenu] = useState("");
  const repair = car?.label==="In repair";
  const onboard = riders.filter(r=>r.confirmed).length;
  function change(cmd:Command) {
    if (!car) return;
    if (cmd==="cancel" && !confirm(repair ? "Cancel assignment? The vehicle stays in repair until cleared by an admin." : "Release this vehicle and dismiss pending check-ins?")) return;
    start(async()=>setError(await run(cmd,car.id,car.since)));
  }
  return <section className="space-y-4">
    {car ? <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4">
      <div className="text-xs font-medium text-primary">Your vehicle · {car.label}</div>
      <h2 className="mt-1 text-xl font-semibold">{car.name}</h2>
      <p className="text-sm">{car.reg} · {onboard}/{car.capacity} students on board</p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Link className={primary} href={"/instructor/vehicle?id="+car.id+"&kind=Vehicle%20remarks"}>Report issue</Link>
        <button className={secondary} disabled={busy||blocked||!!onboard} onClick={()=>change("cancel")}>Cancel assignment</button>
      </div>
      {(blocked||!!onboard) && <p className="mt-2 text-xs">End driving and drop off students before changing the vehicle.</p>}
    </div> : <p className="text-sm text-muted-foreground">Scan the sticker inside an available vehicle to claim it.</p>}
    {error && <p role="alert">{error}</p>}
    <h2 className="flex justify-between font-semibold">School fleet <span className="text-sm font-normal">{cars.filter(c=>c.label==="Available").length} of {cars.length} available</span></h2>
    <ul className="divide-y rounded-2xl border bg-card">
      {cars.map(c=><li key={c.id} className="px-3">
        <div className="flex items-center">
        <Link href={"/instructor/vehicle?id="+c.id} className="flex min-w-0 flex-1 items-center gap-2 py-4 hover:text-primary">
        <span className="rounded-xl bg-muted p-2">{c.type==="car"?<CarFront/>:<Bike/>}</span>
        <div className="flex-1 text-sm font-semibold">{c.name}<div className="text-xs font-normal text-muted-foreground">{c.reg}</div></div>
        <span className={"rounded-full px-2.5 py-1 text-xs font-medium "+(c.label==="Available"?"bg-green-100 text-green-900":c.label==="On road"?"bg-blue-100 text-blue-900":"bg-orange-100 text-orange-900")}>{c.label}</span>
        </Link>
        <button aria-label={"Options for "+c.name} aria-expanded={menu===c.id} onClick={()=>setMenu(menu===c.id?"":c.id)} className="grid size-11 place-items-center rounded-full hover:bg-muted"><EllipsisVertical size={19}/></button>
        </div>
        {menu===c.id && <div className="mb-3 grid divide-y rounded-xl bg-muted px-4 text-sm">
          {["Fuel expense","Maintenance expense","Vehicle remarks"].map(k=><Link key={k} className="py-3 hover:text-primary" href={"/instructor/vehicle?id="+c.id+"&kind="+encodeURIComponent(k)}>{k==="Fuel expense"?"Add fuel expense":k}</Link>)}
        </div>}
      </li>)}
    </ul>
  </section>;
}
