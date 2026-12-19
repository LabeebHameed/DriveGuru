"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  IconBell as Bell,
  IconHelpCircle as CircleHelp,
  IconBook as BookOpen,
  IconCar as CarFront,
  IconChecks as CheckCheck,
  IconChevronDown as ChevronDown,
  IconFilter as Filter,
  IconSchool as GraduationCap,
  IconSearch as Search,
  IconSettings as Settings,
  IconUser as UserRound
} from "@tabler/icons-react";
import { logout } from "@/app/login/actions";
import { AdminShell, MenuButton } from "@/components/shell/admin-shell";
import { ADMIN_NAV, SETTINGS_HREF } from "@/components/shell/admin-nav";
import {
  alertFor, completedLessons, fleetSize, instructors, lessonVehicles, periods, snapshot,
  statuses, students, vehicleTypes, type Reading, type Status,
} from "./fleet";
import { loadRoadRoutes, type RoadRoutes } from "./road-routes";
import { FleetMap } from "./map";


const destinations = [...ADMIN_NAV, { href: "/admin/help", label: "Help", icon: CircleHelp }, { href: SETTINGS_HREF, label: "Courses & settings", icon: Settings }];
const metrics = [
  { label: "Vehicles", title: "Vehicles in the field", icon: CarFront, count: lessonVehicles.length },
  { label: "Instructors", title: "Instructors in the field", icon: UserRound, count: instructors.length },
  { label: "Students", title: "Students in the field", icon: GraduationCap, count: students.length },
  { label: "Underway", title: "Lessons underway", icon: BookOpen, count: lessonVehicles.length },
];
const defaults = { instructor: "", type: "", radius: "" };
const fields = [
  { key: "instructor", label: "Instructor", options: instructors },
  { key: "type", label: "Vehicle type", options: vehicleTypes },
  { key: "radius", label: "School radius", options: ["Inside 10 km", "Outside 10 km"] },
] as const;

function Results({ vehicles, query, select, emptyMessage }: { vehicles: Reading[]; query: string; select: (vehicle: Reading) => void; emptyMessage: string }) {
  const term = query.toLowerCase().trim();
  const match = (s: string) => s.toLowerCase().includes(term);
  const links = destinations.filter(item => match(item.label));
  const groups = [
    { label: "Vehicles", value: (v: Reading) => `${v.id} · ${v.plate} · ${v.model}` },
    { label: "Instructors", value: (v: Reading) => v.instructor },
    { label: "Students", value: (v: Reading) => v.student },
    { label: "Lessons", value: (v: Reading) => v.lesson },
    { label: "Locations", value: (v: Reading) => v.location },
  ].map(group => ({ ...group, items: vehicles.filter(v => group.value(v) && match(group.value(v))) }));
  return (
    <div className="fleet-menu" aria-label="Search results">
      {!links.length && groups.every(group => !group.items.length) && <p role="status">{emptyMessage}</p>}
      {groups.map(({ label, value, items }) => items.length > 0 && (
        <section key={label}><h3>{label}</h3>
          {items.map(v => <button key={v.id} onClick={() => select(v)}>
            {value(v)}<small>{label === "Vehicles" ? v.status : v.id}</small>
          </button>)}
        </section>
      ))}
      {links.length > 0 && <h3>Navigation</h3>}
      {links.map(({ href, label, icon: Icon }) => <Link href={href} key={href}><Icon size={16} />{label}</Link>)}
    </div>
  );
}

export function FleetDashboard() {
  const [elapsed, setElapsed] = useState(0);
  const [routes, setRoutes] = useState<RoadRoutes>();
  const [settledAttempt, setSettledAttempt] = useState(-1);
  const [routeAttempt, setRouteAttempt] = useState(0);
  const [basemapReady, setBasemapReady] = useState(false);
  const token = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    loadRoadRoutes(token, AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)])).then(roads => {
      if (!controller.signal.aborted) {
        setSettledAttempt(routeAttempt);
        const available = Object.entries(roads).filter(([, route]) => route);
        if (available.length) {
          setRoutes(previous => ({ ...previous, ...Object.fromEntries(available) }));
        }
      }
    });
    return () => controller.abort();
  }, [token, routeAttempt]);

  const roadRoutesReady = !!routes && Object.keys(routes).length === fleetSize;
  useEffect(() => {
    const start = performance.now();
    const timer = setInterval(() => setElapsed((performance.now() - start) / 1000), 60);
    return () => clearInterval(timer);
  }, []);
  const [panel, setPanel] = useState("");
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState(1);
  const [filters, setFilters] = useState(defaults);
  const [status, setStatus] = useState<Status>("All");
  const [metric, setMetric] = useState("");
  const [showRadius, setShowRadius] = useState(true);
  const [showTrail, setShowTrail] = useState(true);
  const [showCard, setShowCard] = useState(true);
  const [selectedId, setSelectedId] = useState("DG-048");
  const [read, setRead] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const map = useRef<React.ComponentRef<typeof FleetMap>>(null);

  useEffect(() => {
    function dismiss(event: Event) {
      if (!(event.target instanceof Element)) return;
      if (!event.target.closest("[data-popup]")) setPanel("");
    }
    function shortcut(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setPanel("");
        search.current?.blur();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        search.current?.focus();
        setPanel("search");
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", shortcut);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", shortcut);
    };
  }, []);

  const vehicles = snapshot(elapsed, basemapReady ? routes : undefined);
  const routesLoading = !!token && settledAttempt !== routeAttempt;
  const retryRoutes = token && !roadRoutesReady && !routesLoading
    ? () => setRouteAttempt(attempt => attempt + 1)
    : undefined;
  const alerts = vehicles.filter(v => alertFor(v));
  const filtered = vehicles.filter(v =>
    (!filters.instructor || v.instructor === filters.instructor)
    && (!filters.type || v.type === filters.type)
    && (!filters.radius || (filters.radius === "Inside 10 km") === (v.distance <= 10)));
  const visible = filtered.filter(v => status === "All" || status === v.status);
  const selected = visible.find(v => v.id === selectedId) || visible[0];
  const filterCount = Object.values(filters).filter(Boolean).length;
  const toggle = (name: string) => setPanel(panel === name ? "" : name);

  function select(vehicle: Reading) {
    if (!visible.some(v => v.id === vehicle.id)) {
      setStatus("All");
      setFilters(defaults);
      setMetric("");
    }
    setShowTrail(true);
    setSelectedId(vehicle.id);
    setShowCard(true);
    map.current?.center(vehicle);
    setPanel("");
    setQuery("");
  }

  function changeStatus(next: Status, pill = "") {
    setStatus(next);
    setMetric(pill);
    const matches = filtered.filter(v => next === "All" || v.status === next);
    setShowCard(false);
    map.current?.fit(matches);
  }

  function clearFilters() {
    setShowCard(false);
    setFilters(defaults);
    setStatus("All");
    setMetric("");
    map.current?.fit(vehicles);
    setPanel("");
  }

  return (
    <AdminShell dashboard>
      <main className="fleet-workspace">
        <header className="fleet-header">
          <MenuButton />
          <div className="fleet-metrics">
            {metrics.map(({ label, title, icon: Icon, count }) => (
              <button key={label} title={title} aria-pressed={metric === label}
                onClick={() => metric === label ? changeStatus("All") : changeStatus("Active", label)}>
                <Icon />{label} <b>{count}</b>
              </button>
            ))}
            <Link href="/admin/reports" title={`Simulated lessons · ${periods[period]} · Open school reports`}>
              <CheckCheck />Completed <b>{completedLessons[period]}</b>
            </Link>
          </div>
          <div className="fleet-search" data-popup onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) setPanel("");
          }}>
            <Search size={16} />
            <input type="search" placeholder="Search fleet, people, places" aria-label="Search dashboard"
              ref={search} value={query} onFocus={() => setPanel("search")} onClick={() => setPanel("search")}
              onChange={e => { setQuery(e.target.value); setPanel("search"); }}
              onKeyDown={e => {
                if (e.key === "Enter") e.currentTarget.parentElement?.querySelector<HTMLElement>("button, a")?.click();
              }} />
            {!query && <kbd>⌘ K</kbd>}
            {panel === "search" && <Results vehicles={vehicles} query={query} select={select}
              emptyMessage={"No matches found"} />}
          </div>
          <div className="fleet-account" data-popup>
            <button className="fleet-bell" aria-label="Notifications" data-read={read}
              aria-expanded={panel === "notifications"} onClick={() => { toggle("notifications"); setRead(true); }}><Bell size={17} /></button>
            <button className="fleet-profile" aria-label="Profile" aria-expanded={panel === "profile"} onClick={() => toggle("profile")}>
              <i>AD</i><span>Admin<small>DriveGuru</small></span><ChevronDown size={14} />
            </button>
            {panel === "notifications" && <div className="fleet-menu">
              <h3>Fleet alerts</h3>
              {!alerts.length && <p role="status">No fleet alerts</p>}
              {alerts.map(v =>
                <button key={v.id} onClick={() => select(v)}>{v.id} · {alertFor(v)}</button>)}
            </div>}
            {panel === "profile" && <div className="fleet-menu">
              <h3>DriveGuru · Admin</h3>
              <Link href={SETTINGS_HREF}>Courses & settings</Link>
              <Link href="/admin/reports">Reports & collections</Link>
              <form action={logout}><button>Sign out</button></form>
            </div>}
          </div>
        </header>
        <div className="fleet-heading">
          <h1>Dashboard</h1>
          <div data-popup>
            <button onClick={() => toggle("period")} aria-expanded={panel === "period"}>{periods[period]} <ChevronDown size={15} /></button>
            {panel === "period" && <div className="fleet-menu">
              <h3>Completed lessons</h3>
              {periods.map((label, i) => <button key={label} aria-pressed={period === i}
                onClick={() => { setPeriod(i); setPanel(""); }}>{label}<small>{completedLessons[i]}</small></button>)}
            </div>}
          </div>
        </div>
        <div className="fleet-tools">
          <div className="fleet-statuses">
            {statuses.map(label => (
              <button key={label} aria-pressed={status === label} onClick={() => changeStatus(label)}>
                {label}<b>{label === "All" ? filtered.length : filtered.filter(v => v.status === label).length}</b>
              </button>
            ))}
          </div>
          <div data-popup className="fleet-filters">
            <button title="More filters" aria-label="More filters" aria-expanded={panel === "filters"} onClick={() => toggle("filters")}>
              <Filter size={16} />{filterCount > 0 && <b>{filterCount}</b>}
            </button>
            {panel === "filters" && <div className="fleet-menu">
              {fields.map(({ key, label, options }) => (
                <div className="fleet-filter-field" key={key}>
                  <label htmlFor={`fleet-filter-${key}`}>{label}</label>
                  <select id={`fleet-filter-${key}`} value={filters[key]} onChange={event => {
                    setFilters({ ...filters, [key]: event.target.value });
                    setShowCard(false);
                    map.current?.fit();
                    setMetric("");
                  }}>
                    <option value="">Any</option>
                    {options.map(option => <option key={option}>{option}</option>)}
                  </select>
                </div>
              ))}
              <button onClick={clearFilters}>Clear filters</button>
            </div>}
          </div>
          <div className="fleet-toggles">
            <span className="simulation-label">Simulated fleet</span>
            <select className="fleet-vehicle-select" aria-label="Choose vehicle" value={showCard ? selected?.id ?? "" : ""}
              onChange={event => {
                const vehicle = visible.find(item => item.id === event.target.value);
                if (vehicle) select(vehicle);
              }}>
              <option value="" disabled>Choose vehicle</option>
              {visible.map(vehicle => <option key={vehicle.id} value={vehicle.id}>{vehicle.id} · {vehicle.model}</option>)}
            </select>
            <button role="switch" aria-checked={showRadius} onClick={() => setShowRadius(!showRadius)}>10 km radius<i /></button>
            <button role="switch" aria-checked={showTrail} onClick={() => {
              setShowTrail(!showTrail);
            }}>{showTrail ? "Hide routes" : "Show routes"}<i /></button>
          </div>
        </div>
        <FleetMap ref={map} routes={routes} basemapReady={basemapReady} setBasemapReady={setBasemapReady} routesLoading={routesLoading} retryRoutes={retryRoutes} clearFilters={clearFilters} restoreFleet={() => { setShowTrail(true); clearFilters(); }}
          vehicles={visible} selected={selected} showRadius={showRadius} showTrail={showTrail}
          showCard={showCard} select={select} />
      </main>
    </AdminShell>
  );
}
