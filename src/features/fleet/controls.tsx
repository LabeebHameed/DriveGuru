"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CarFront, Bike, Fuel, ScanLine, TriangleAlert, Wrench, X } from "lucide-react";
import { Scanner } from "./scanner";
import { instructorRevision, run } from "./actions";
import type { Command, Fleet } from "./store";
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

export function VehicleScan({disabled=false,variant="pill"}:{disabled?:boolean;variant?:"pill"|"icon"}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open,setOpen] = useState(false);
  const [busy,start] = useTransition();
  const [error,setError] = useState("");
  return <>
    <button disabled={disabled || busy} aria-label={variant==="icon"?"Scan a car’s QR sticker":undefined}
      className={variant==="icon" ? "grid size-[38px] place-items-center rounded-full border bg-card disabled:opacity-40" : primary}
      onClick={()=>{setOpen(true);setError("");dialog.current?.showModal();}}>
      <ScanLine size={variant==="icon"?16:18} aria-hidden="true"/>{variant==="pill" && "Scan QR"}
    </button>
    <dialog ref={dialog} onClose={()=>setOpen(false)} className="m-auto w-[90%] max-w-sm rounded-[28px] bg-card p-5 text-foreground backdrop:bg-black/50">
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

/** Side view of the car on the hero card. */
function CarArt() {
  return <svg width="190" height="96" viewBox="0 0 190 96" aria-hidden="true">
    <ellipse cx="95" cy="86" rx="80" ry="6" fill="#17603f" opacity="0.15"/>
    <path d="M14 66 V52 Q14 44 24 42 L52 38 L74 20 Q80 16 90 16 H128 Q138 16 146 24 L160 40 Q176 42 178 52 V66 Q178 72 172 72 H20 Q14 72 14 66 Z" fill="#151515"/>
    <path d="M80 24 H104 V40 H62 Z" fill="#cfe3d7"/><path d="M110 24 H128 Q134 24 140 30 L148 40 H110 Z" fill="#cfe3d7"/>
    <circle cx="50" cy="72" r="13" fill="#151515" stroke="#e3f0e8" strokeWidth="4"/><circle cx="50" cy="72" r="5" fill="#6b6b66"/>
    <circle cx="144" cy="72" r="13" fill="#151515" stroke="#e3f0e8" strokeWidth="4"/><circle cx="144" cy="72" r="5" fill="#6b6b66"/>
  </svg>;
}

const statusChip = (label:string) => label==="Available" ? "bg-muted text-ink-2" : label==="On road" ? "bg-accent-tint text-primary" : "bg-bad-tint text-bad";

export function FleetPanel({fleet,blocked,papers}:{fleet:Fleet;blocked:boolean;papers?:Papers|null}) {
  const {cars,riders} = fleet;
  const car = cars.find(c=>c.mine);
  const [busy,start] = useTransition();
  const [error,setError] = useState("");
  const [free,setFree] = useState(false);
  const repair = car?.label==="In repair";
  const onboard = riders.filter(r=>r.confirmed).length;
  const sorted = [...cars].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
  const shown = free ? sorted.filter(c=>c.label==="Available") : sorted;
  function change(cmd:Command) {
    if (!car) return;
    if (cmd==="cancel" && !confirm(repair ? "Cancel assignment? The vehicle stays in repair until cleared by an admin." : "Release this vehicle and dismiss pending check-ins?")) return;
    start(async()=>setError(await run(cmd,car.id,car.since)));
  }
  const tile = "flex h-[76px] flex-col items-center justify-center gap-[7px] rounded-[22px] border bg-card text-xs";
  return <section>
    {car ? <>
      <div className="overflow-hidden rounded-[28px] border bg-card">
        <div className="relative flex h-32 items-center justify-center bg-accent-tint">
          <CarArt/>
          <span className={"absolute top-3 left-3 flex h-6 items-center gap-1.5 rounded-full bg-card px-2.5 text-[11px] font-medium "+(car.label==="In repair"?"text-bad":"text-primary")}>
            <span className="size-1.5 rounded-full bg-current"/>{car.label}</span>
          <span className="absolute top-3 right-3 flex h-6 items-center rounded-full bg-card px-2.5 text-[11px] font-medium">{car.name}</span>
        </div>
        <div className="flex flex-col gap-3 px-4 pt-3.5 pb-4">
          <div>
            <div className="text-[19px] font-semibold tracking-tight">{car.reg}</div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">{car.type==="car"?"Car":"Two-wheeler"} · {onboard}/{car.capacity} students on board</div>
          </div>
          {papers && <div className="grid grid-cols-3 gap-1.5">
            {papers.items.map(p=><div key={p.label} className={"rounded-[14px] px-2.5 py-[9px] "+(p.tone==="warn"?"bg-warn-tint text-warn":"bg-background")}>
              <div className={"text-[10px] "+(p.tone==="warn"?"":"text-muted-foreground")}>{p.label}</div>
              <div className="mt-0.5 text-xs font-medium">{p.text}</div>
            </div>)}
          </div>}
          <div className="flex items-center justify-between gap-3">
            <button className="h-9 rounded-full border px-4 text-xs font-medium disabled:opacity-50" disabled={busy||blocked||!!onboard} onClick={()=>change("cancel")}>Cancel assignment</button>
            <Link href={"/instructor/vehicle?id="+car.id} className="text-xs font-medium text-primary">Details</Link>
          </div>
          {(blocked||!!onboard) && <p className="text-xs text-muted-foreground">End driving and drop off students before changing the vehicle.</p>}
        </div>
      </div>
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        <Link className={tile} href={"/instructor/vehicle?id="+car.id+"&kind=Fuel%20expense"}><Fuel size={20} strokeWidth={1.8} aria-hidden="true"/>Log fuel</Link>
        <Link className={tile} href={"/instructor/vehicle?id="+car.id+"&kind=Maintenance%20expense"}><Wrench size={20} strokeWidth={1.8} aria-hidden="true"/>Service</Link>
        <Link className={tile+" !border-0 !bg-bad-tint font-medium text-bad"} href={"/instructor/vehicle?id="+car.id+"&kind=Vehicle%20remarks"}><TriangleAlert size={20} strokeWidth={1.8} aria-hidden="true"/>Report issue</Link>
      </div>
    </> : <div className="flex flex-col items-center gap-3 rounded-[28px] border bg-card px-6 py-8 text-center">
      <div className="grid size-14 place-items-center rounded-full bg-accent-tint text-primary"><ScanLine size={24} aria-hidden="true"/></div>
      <div className="text-[15px] font-semibold">Scan a car’s QR to start</div>
      <p className="text-sm text-muted-foreground">Scan the sticker inside an available vehicle to claim it.</p>
      <VehicleScan/>
    </div>}
    {error && <p role="alert" className="mt-2 text-sm">{error}</p>}
    <div className="mt-5 mb-2.5 flex items-center justify-between">
      <h2 className="text-sm font-semibold">School fleet</h2>
      <div className="flex gap-1" role="group" aria-label="Filter fleet">
        {([["All "+cars.length,false],["Free "+cars.filter(c=>c.label==="Available").length,true]] as const).map(([label,value])=>
          <button key={label} aria-pressed={free===value} onClick={()=>setFree(value)}
            className={"flex h-6 items-center rounded-full px-[9px] text-[11px] "+(free===value?"bg-foreground text-background":"border bg-card")}>{label}</button>)}
      </div>
    </div>
    <ul className="grid grid-cols-2 gap-2">
      {shown.map(c=><li key={c.id}>
        <Link href={"/instructor/vehicle?id="+c.id} className="flex h-full flex-col gap-2 rounded-[20px] border bg-card p-3 hover:border-primary">
          <div className="flex items-start justify-between gap-2"><span className="min-w-0"><span className="block font-semibold">{c.name.split(" – ")[0]}</span>
            {c.name.includes(" – ") && <span className="block truncate text-[11px] text-muted-foreground">{c.name.split(" – ").slice(1).join(" – ")}</span>}</span>
            <span className={"flex h-5 shrink-0 items-center rounded-full px-2 text-[10px] font-medium "+statusChip(c.label)}>{c.label}</span></div>
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">{c.type==="car"?<CarFront size={13} aria-hidden="true"/>:<Bike size={13} aria-hidden="true"/>}{c.reg}</div>
        </Link>
      </li>)}
    </ul>
  </section>;
}
