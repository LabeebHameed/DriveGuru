"use client";

import { useState } from "react";
import { RouteMap, type Stops } from "@/features/fleet/route-map";
import { saveStops } from "./save-stops";

export function LessonStops({id,stops,locked}:{id:string;stops:Stops|null;locked:boolean}) {
  const [editing,edit] = useState(false);
  const [field,choose] = useState<"pickup"|"drop">("pickup");
  const [points,setPoints] = useState<Partial<Stops>>(stops??{});
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  if (!editing || locked) return <div className="grid gap-2">
    <RouteMap entries={stops?[{...stops,name:"Your stops",number:1}]:[]}/>
    {!locked && <button className="rounded-xl bg-primary p-3 text-sm font-medium text-primary-foreground"
      onClick={()=>{setPoints(stops??{});choose("pickup");edit(true);setMessage("");}}>
      {stops?"Edit pickup and drop-off":"Set pickup and drop-off"}</button>}
  </div>;
  return <form className="grid gap-2 text-sm" onSubmit={async e=>{
    e.preventDefault();
    if (!points.pickup) return setMessage("Choose a pickup point.");
    setBusy(true);
    try {
      const error=await saveStops(id,{pickup:points.pickup,drop:points.drop??points.pickup,label:points.label??""});
      if (error) setMessage(error);
      else edit(false);
    } catch { setMessage("Could not save. Try again."); }
    finally {setBusy(false);}
  }}>
    <div className="flex gap-2">{(["pickup","drop"] as const).map(k=>
      <button type="button" key={k} className="flex-1 rounded-lg border p-2 aria-pressed:bg-primary aria-pressed:text-primary-foreground"
        aria-pressed={field===k} onClick={()=>choose(k)}>{k==="pickup"?"Pickup":"Drop-off"} {points[k]?"✓":""}</button>)}</div>
    <RouteMap key={field} entries={[]} target={points[field]??points.pickup} onPick={point=>setPoints({...points,[field]:point})}/>
    <p className="text-xs">{points[field]?.map(n=>n.toFixed(5)).reverse().join(", ") || (field==="drop"?"Defaults to your pickup point.":"Choose your pickup point.")}</p>
    <label>Pickup landmark<input required maxLength={100} className="mt-1 w-full rounded-lg border p-2" placeholder="e.g. Main gate" value={points.label??""} onChange={e=>setPoints({...points,label:e.target.value})}/></label>
    <p className="text-xs text-muted-foreground">Saved stops are shared with your assigned instructor. Leave drop-off unset to return to pickup.</p>
    {message && <p role="alert">{message}</p>}
    <div className="flex gap-3"><button disabled={busy} className="rounded-xl bg-primary px-4 py-3 text-primary-foreground">Save stops</button>
      <button type="button" disabled={busy} onClick={()=>edit(false)}>Cancel</button></div>
  </form>;
}
