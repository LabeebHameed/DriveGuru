"use client";

import { useState } from "react";
import type { lessons } from "@/db/schema";
export type Stops = NonNullable<typeof lessons.$inferSelect.stops>;
type Point = Stops["pickup"];
type Entry = Stops & {number:number;name:string};
const pune: Point = [73.8567,18.5204];

// Web Mercator coordinates in tile units at zoom zero.
function project([lon, lat]: [number, number]) {
  const radians = Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI / 180;
  return [(lon + 180) / 360, (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2] as const;
}



export function RouteMap({entries, onPick, target}:{entries:Entry[];onPick?:(p:Point)=>void;target?:Point}) {
  const [selection,select] = useState(0);
  const [view,setView] = useState<{center:Point;level:number}>();
  const [failed,setFailed] = useState(false);
  const chosen = entries.find(e=>e.number===selection) ?? entries[0];
  const route = entries.length ? entries.flatMap(e=>[e.pickup,e.drop]) : [target ?? pune];
  const coordinates = route.map(project);
  const xs = coordinates.map(([x])=>x), ys = coordinates.map(([,y])=>y);
  const west = Math.min(...xs), north = Math.min(...ys);
  const width = Math.max(...xs)-west, height = Math.max(...ys)-north;
  const fit = Math.max(0,Math.min(16,Math.floor(Math.log2(Math.min(300/width,160/height)/256))));
  const zoom = view?.level ?? (entries.length || target ? fit : 12);
  const [cx,cy] = view?.center ?? [west+width/2,north+height/2];
  const scale = 256 * 2 ** zoom;
  const left = cx * scale - 200, top = cy * scale - 140;
  function shift(dx:number,dy:number,level=zoom) {
    setView({center:[cx+dx/scale,cy+dy/scale],level:Math.min(18,Math.max(1,level))});
  }
  function pick(x:number,y:number) {
    const a = (left+x)/scale, b = (top+y)/scale;
    const point:Point = [a*360-180,Math.atan(Math.sinh(Math.PI*(1-2*b)))*180/Math.PI];
    if (Math.abs(point[0])>180 || Math.abs(point[1])>85) return;
    setView({center:[a,b],level:zoom});
    onPick?.(point);
  }
  const tiles = [];
  for (let i = Math.floor(left / 256); i * 256 < left + 400; i++) {
    for (let j = Math.floor(top / 256); j * 256 < top + 280; j++) {
      if (i < 0 || j < 0 || i >= 2 ** zoom || j >= 2 ** zoom) continue;
      tiles.push(<image onError={()=>setFailed(true)} key={i + "-" + j} width="256.5" height="256.5"
        x={i * 256 - left} y={j * 256 - top}
        href={`https://tile.openstreetmap.org/${zoom}/${i}/${j}.png`} />);
    }
  }

  return <div className="overflow-hidden rounded-2xl border bg-card text-sm">
    <div className="relative bg-muted">
      <svg viewBox="0 0 400 280" className={"block w-full "+(onPick?"cursor-crosshair":"")} aria-label="Pickup and drop-off map"
        onClick={ev=>{
          if (!onPick) return;
          const box=ev.currentTarget.getBoundingClientRect();
          pick(400*(ev.clientX-box.left)/box.width,280*(ev.clientY-box.top)/box.height);
        }}>
        {tiles}
        {route.map((point,i)=>{
          const entry=entries[Math.floor(i/2)];
          if (!entry && !target) return null;
          const [a,b]=project(point);
          const x=a*scale-left,y=b*scale-top;
          if (entry && i%2 && pair(entry.pickup)===pair(entry.drop)) return null;
          const active=entry===chosen;
          const color=i%2?"#bc3f21":"#17603f";
          return <g key={i} transform={`translate(${x} ${y})`} className="cursor-pointer"
            onClick={()=>entry && select(entry.number)}>
            {active && <circle r="20" fill={color} opacity=".25"/>}
            {i%2 ? <path d="M-11 -11L11 11M11 -11L-11 11" stroke="white" strokeWidth="11"/> : null}
            {i%2 ? <path d="M-11 -11L11 11M11 -11L-11 11" stroke={color} strokeWidth="6"/> :
              <><circle r="14" fill={color} stroke="white" strokeWidth="3"/>
              <text y="5" textAnchor="middle" fontWeight="bold" fill="white">{entry?.number??"•"}</text></>}
          </g>;
        })}
      </svg>
      <div className="absolute top-2 right-2 grid divide-y rounded-lg bg-white text-lg text-black shadow [&_button]:size-9">
        <button type="button" aria-label="Zoom in" onClick={()=>shift(0,0,zoom+1)}>+</button>
        <button type="button" aria-label="Zoom out" onClick={()=>shift(0,0,zoom-1)}>−</button>
        <button type="button" aria-label="Reset map" onClick={()=>setView(undefined)}>⌖</button>
      </div>
      <a className="absolute right-0 bottom-0 bg-white/95 px-1.5 text-[11px] text-black" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>
    </div>
    {failed && <p className="p-2 text-xs">Some map tiles failed to load. Check your connection.</p>}
    {chosen ? <div className="grid gap-2 p-3">
      {entries.length>1 && <select aria-label="Student stops" className="rounded-lg border p-2" value={chosen.number} onChange={e=>{select(+e.target.value);setView(undefined);}}>
        {entries.map(e=><option key={e.number} value={e.number}>{e.number} · {e.name}</option>)}</select>}
      <strong>{chosen.name} · {chosen.label}</strong>
      <div className="flex justify-between text-xs font-medium">
        <a className="text-primary" href={pin(chosen.pickup)} target="_blank" rel="noreferrer">● Pickup ↗</a>
        {pair(chosen.pickup)===pair(chosen.drop) ? <span>Same drop-off</span> : <>
        <a className="text-orange-700" href={pin(chosen.drop)} target="_blank" rel="noreferrer">✕ Drop-off ↗</a>
        <a href={`https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${pair(chosen.pickup)}%3B${pair(chosen.drop)}`} target="_blank" rel="noreferrer">Directions ↗</a></>}
      </div>
    </div> : <p className="p-3 text-xs">{onPick?"Tap the map to place a pin. Zoom in to refine it.":"Pune · No pickup points saved yet."}</p>}
  </div>;
}

function pair([lon,lat]:Point) { return lat+","+lon; }
function pin([lon,lat]:Point) { return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`; }
