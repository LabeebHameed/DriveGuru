"use client";

import Link from "next/link";
import { useContext, useEffect, useState } from "react";
import { IconCar, IconChecks, IconMapPin, IconSearch, IconUser, IconX } from "@tabler/icons-react";
import { AdminShell, MenuButton } from "@/components/shell/admin-shell";
import { ThemeContext } from "@/components/shell/admin-theme";
import { NotificationInbox } from "@/components/notifications/inbox";
import { MapView, type MapMarker, type MapLine } from "@/components/map/map-view";
import { SCHOOL } from "@/server/geo/school";
import { haversineKm } from "@/server/geo/haversine";
import { VehiclePortrait } from "../fleet/vehicle-portrait";
import { STOP_LABEL } from "../routes/status";
import type { DashboardData } from "./data";

const statuses = ["All", "Active", "Idle", "Maintenance", "Offline"];
const periods = ["Today", "Last 7 days", "Last 30 days"];
const clock = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });

export function LiveDashboard({ initial }: { initial: DashboardData }) {
  const [data, setData] = useState(initial);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [period, setPeriod] = useState(0);
  const [focus, setFocus] = useState("");
  const [showCard, setShowCard] = useState(true);
  const [radius, setRadius] = useState(false);
  const [trails, setTrails] = useState(true);
  const { dark } = useContext(ThemeContext);

  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    const refresh = async () => {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const res = await fetch("/api/admin/fleet/live?dashboard", { cache: "no-store", signal: controller.signal });
        if (!res.ok) throw Error();
        setData(await res.json());
        setFailed(false);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally { pending = false; }
    };
    const timer = setInterval(refresh, 10000);
    return () => { clearInterval(timer); controller.abort(); };
  }, []);

  const cars = data.inventory.map(v => {
    const live = data.fleet.find(f => f.vehicle.id === v.id);
    const fix = live?.position;
    const fresh = fix && Date.parse(data.at) - Date.parse(fix.recordedAt) < 120000;
    const state = v.status !== "available" ? "Maintenance" : !live ? "Idle" : fresh ? "Active" : "Offline";
    return { ...v, live, fix, state };
  }).sort((a, b) => Number(!!b.fix) - Number(!!a.fix) || Number(!!b.live) - Number(!!a.live));
  const matches = cars.filter(c => [c.name, c.plate, c.live?.instructor.name, c.live?.currentStop?.learner, c.live?.currentStop?.pickupAddress]
    .join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const visible = matches.filter(c => status === "All" || c.state === status);
  const current = visible.find(c => c.id === focus) ?? visible[0];
  const stop = current?.live?.currentStop;
  const select = (id: string) => { setFocus(id); setShowCard(true); };
  const markers: MapMarker[] = [{ id: "school", ...SCHOOL, shape: "pill", label: "FirstGear" }];
  const lines: MapLine[] = [];
  for (const c of visible) {
    if (!c.fix) continue;
    const color = c.state === "Offline" ? "#9a6400" : "#08745e";
    markers.push({ id: c.id, lat: c.fix.lat, lng: c.fix.lng, shape: "car", heading: c.fix.heading ?? 0,
      color, title: c.name + " · " + c.live?.instructor.name, onSelect: () => select(c.id) });
    if (trails && c.live && c.live.trail.length > 1) lines.push({
      id: c.id, coordinates: c.live.trail.map(p => [p.lng, p.lat]), color, width: 4,
    });
  }

  return <AdminShell dashboard>
    <main className="fleet-workspace">
      <header className="fleet-header">
        <MenuButton />
        <div className="fleet-metrics">
          <Link href="/admin/vehicles"><IconCar />Vehicles <b>{cars.length}</b></Link>
          <Link href="/admin/routes"><IconMapPin />Checked out <b>{data.fleet.length}</b></Link>
          <Link href="/admin/instructors"><IconUser />At the wheel <b>{data.fleet.filter(c => c.currentStop?.stopStatus === "driving").length}</b></Link>
          <Link href="/admin/reports"><IconChecks />Completed <b>{data.completed[period]}</b></Link>
        </div>
        <div className="fleet-search"><IconSearch size={16}/><input type="search" value={query} placeholder="Search fleet, people, places" aria-label="Search fleet" onChange={e => {setQuery(e.target.value); setFocus(""); setShowCard(true);}} /></div>
        <NotificationInbox className="fleet-bell border-0"/>
      </header>
      <div className="fleet-heading">
        <h1>Live fleet</h1>
        <select className="rounded-full border bg-card px-4 py-2" aria-label="Completed lessons period" value={period} onChange={e => setPeriod(Number(e.target.value))}>
          {periods.map((p, i) => <option value={i} key={p}>{p}</option>)}
        </select>
      </div>
      <div className="fleet-tools">
        <div className="fleet-statuses">{statuses.map(s => <button key={s} aria-pressed={s === status} onClick={() => {setStatus(s); setFocus(""); setShowCard(true);}}>
          {s}<b>{matches.filter(c => s === "All" || c.state === s).length}</b>
        </button>)}</div>
        <div className="fleet-toggles">
          <select className="fleet-vehicle-select" aria-label="Choose vehicle" value={showCard ? current?.id ?? "" : ""} onChange={e => select(e.target.value)}>
            <option value="" disabled>Choose vehicle</option>
            {visible.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
          <button role="switch" aria-checked={radius} onClick={() => setRadius(!radius)}>10 km radius<i /></button>
          <button role="switch" aria-checked={trails} onClick={() => setTrails(!trails)}>GPS trails<i /></button>
        </div>
      </div>
      <div className="fleet-map">
        <MapView className="h-full min-h-96 rounded-none" markers={markers} lines={lines} theme={dark ? "dark" : "light"}
          serviceArea={radius} focusMarker={focus} fitKey={markers.map(m => m.id).join() + focus + radius}
          fitPadding={{ left: 80, right: 70, top: 64, bottom: 64 }} />
        {showCard && current && <div className="fleet-detail-pane">
          <section className="fleet-card" aria-label="Vehicle details">
            <header>
              <div className="fleet-portrait"><VehiclePortrait type={current.type} name={current.name} /></div>
              <div><h2>{current.name.split(" – ")[0]}<span>{current.state}</span></h2><p>{current.plate} · {current.name.split(" – ")[1]}</p></div>
              <button aria-label="Close details" onClick={() => setShowCard(false)}><IconX size={16}/></button>
            </header>
            {stop && <div className="fleet-session"><p>{STOP_LABEL[stop.stopStatus]} · {clock.format(new Date(stop.startsAt))}</p>
              <h3>{stop.learner}</h3><span>{stop.pickupAddress}</span></div>}
            <dl className="fleet-people">
              <div><dt>Instructor</dt><dd>{current.live?.instructor.name ?? "Unassigned"}</dd></div>
              <div><dt>Last GPS fix</dt><dd>{current.fix ? clock.format(new Date(current.fix.recordedAt)) : "No location"}</dd></div>
              {current.fix && <div><dt>Distance from school</dt><dd>{haversineKm(SCHOOL, current.fix).toFixed(1)} km</dd></div>}
            </dl>
            <div className="mt-4 flex justify-between text-primary"><Link href={`/admin/vehicles/${current.id}`}>Vehicle record ↗</Link><Link href="/admin/routes">View routes ↗</Link></div>
          </section>
        </div>}
        {!visible.length && <div className="absolute top-4 left-4 rounded-xl bg-card p-4">No matching vehicles</div>}
        <span className="absolute bottom-4 left-4 rounded-full bg-card px-4 py-2 shadow-sm" role="status">
          {failed ? "Refresh failed · Last known positions" : `${markers.length - 1} GPS positions · Updated ${clock.format(new Date(data.at))}`}
        </span>
      </div>
    </main>
  </AdminShell>;
}
