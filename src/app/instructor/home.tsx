"use client";

import { useRef, useState } from "react";
import { CarFront, CircleUserRound, House, Timer, X } from "lucide-react";
import { Scanner } from "@/features/instructor/scanner";
import { useTrip } from "@/features/instructor/use-trip";
import { Logo } from "@/components/logo";
import { ServiceWorkerRegister } from "@/components/shell/sw-register";
import { logout } from "@/app/login/actions";
import { RouteMap, stops } from "@/features/instructor/route-map";

const tabs = [["Home", House], ["Session", Timer], ["Vehicle", CarFront], ["Profile", CircleUserRound]] as const;
type Lesson = { id: string; name: string; type: string; status: string; minutes: number; time: string };

export function Home({ profile, date, lessons, fleet, attendance }: {
  profile: { name: string; email: string };
  date: string;
  lessons: Lesson[];
  fleet: { name: string; reg: string; status: string }[];
  attendance: (id: string, absent: boolean) => Promise<boolean>;
}) {
  const preview = profile.email.endsWith("@driveguru.test");
  const [demo, setDemo] = useState(preview);
  const [tab, setTab] = useState("Home");
  const [absent, setAbsent] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [details, setDetails] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const rows: Lesson[] = demo ? stops.map(([name, type], i) => ({
    name, type, id: name, minutes: type === "Regular" ? 30 : 60,
    time: ["8:00 am", "8:30 am", "9:30 am", "10:00 am", "10:30 am"][i] ?? "",
    status: absent.includes(name) ? "no_show" : "scheduled",
  })) : lessons;
  const [scan, setScan] = useState(false);
  const { rides, active, clock, update, ready, reset } = useTrip("trip:" + profile.email + ":" + date + ":" + demo);
  const vehicle = demo ? fleet.find(v => v.reg === "KA01CD5678") : undefined;
  const driver = rows.find(s => s.id === active);
  function status(s: Lesson) {
    if (s.status === "no_show") return "Absent";
    if (s.status !== "scheduled") return s.status;
    return rides[s.id]?.state ?? "Waiting";
  }
  const current = rows[index];
  const missing = current?.status === "no_show";
  const state = current && status(current);
  const minutes = current?.type === "Refresher" ? 60 : 30;
  function change(next: Parameters<typeof update>[1]) {
    if (!current) return;
    update(current.id, next, minutes);
    setScan(false);
    dialog.current?.close();
  }
  function open(i: number) {
    setScan(false);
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
      <ServiceWorkerRegister />
      <header className="flex h-12 min-[731px]:h-14 items-center justify-between">
        <Logo /><span className="text-sm text-muted-foreground">{date}</span>
      </header>
      <main>
        <div className="mb-2 flex items-center justify-between">
          <h1 className="text-2xl font-semibold tracking-tight">{tab === "Home" ? "Today’s route" : tab}</h1>
          {preview && (tab === "Home" || tab === "Session") &&
            <div className="flex rounded-full border bg-card p-1 text-xs font-medium">
              {["Demo", "My lessons"].map((label, i) =>
                <button key={label} aria-pressed={demo === !i} disabled={!!active && demo !== !i} onClick={() => setDemo(!i)}
                  className="rounded-full px-3 py-2 aria-pressed:bg-primary aria-pressed:text-primary-foreground">{label}</button>)}
            </div>}
        </div>
        {(tab === "Home" || tab === "Vehicle") &&
          <div className="mb-2 flex items-center gap-2 text-xs">
            <CarFront size={17} className="text-primary"/>
            <span>{demo ? "Assigned vehicle (demo)" : "Assigned vehicle"}</span>
            <b>{vehicle ? vehicle.name + " · " + vehicle.reg : "Not assigned"}</b>
          </div>}
        {driver && <button className="mb-2 flex w-full justify-between rounded-xl bg-primary px-4 py-3 font-semibold text-primary-foreground" onClick={() => open(rows.indexOf(driver))}>
          <span>{driver.name} · {clock === "00:00" ? "Time’s up" : "Driving"}</span><span className="tabular-nums">{clock}</span>
        </button>}
        {tab === "Home" && <>
          {demo ? <RouteMap open={open}/> : <p className="rounded-xl border bg-card p-5">Route and pickup locations unavailable.</p>}
          <div className="mt-2 mb-2 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Students</h2>
            <span className="text-xs text-muted-foreground">{demo ? "Demo route · 5 seats" : "Today’s lessons"}</span>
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
        </>}
        {tab === "Session" && demo && !active && <button className="mb-3 text-sm text-primary" onClick={() => { reset(); setAbsent([]); }}>Reset demo trip</button>}
        {tab === "Session" && rows.map((s, i) =>
          <button key={s.id} onClick={() => open(i)} className="mb-2 flex w-full justify-between rounded-xl border bg-card p-4 text-left text-sm">
            <span>{s.name} · {s.minutes} min<br/>{s.time}</span>{status(s)}
          </button>)}
        {!rows.length && (tab === "Session" || tab === "Home") && <p>No lessons today.</p>}
        {tab === "Vehicle" && <>
          <h2 className="mb-3">School fleet</h2>
          {!fleet.length && <p>No vehicles registered.</p>}
          {fleet.map(v => <p key={v.reg} className="mb-2 rounded-xl border bg-card p-4">{v.name} · {v.reg}<br/>{v.status.replace("_", " ")}</p>)}
        </>}
        {tab === "Profile" && <form action={logout} className="rounded-xl border bg-card p-5">
          <strong>{profile.name}</strong><p>{profile.email}</p><button className="mt-5 font-medium text-primary">Sign out</button>
        </form>}
      </main>
      <nav className="fixed z-10 inset-x-0 bottom-0 mx-auto flex max-w-md rounded-t-2xl border bg-card shadow-[0_-4px_20px_#0000000a] pb-[env(safe-area-inset-bottom)]">
        {tabs.map(([name, Icon]) => <button key={name} aria-current={name === tab ? "page" : undefined}
          onClick={() => setTab(name)} className="flex flex-1 flex-col items-center gap-1 py-2 text-xs font-medium text-muted-foreground aria-current:text-primary">
          <span className={name === tab ? "rounded-full bg-primary/10 px-4 py-1" : "py-1"}><Icon size={21}/></span>{name}
        </button>)}
      </nav>
      <dialog onClose={() => setScan(false)} ref={dialog} aria-label="Student options" className="m-auto w-[90%] max-w-sm rounded-2xl bg-card p-5 text-foreground backdrop:bg-black/40">
        {current && <>
          <div className="flex items-center justify-between"><h2 className="text-xl font-semibold">{current.name}</h2>
            <button aria-label="Close" onClick={() => dialog.current?.close()} className="p-2"><X size={20}/></button></div>
          <p className="mb-4 text-sm">{demo && "Demo · "}{current.type} · {current.time} · {minutes} min · {state}</p>
          {scan ? <>
            <Scanner code={"driveguru:" + current.id} accept={() => change("Picked up")}/>
            <button className="w-full rounded-lg border p-3" onClick={() => setScan(false)}>Cancel scan</button>
          </> : <>
          <div className="mb-2 grid gap-2 [&_button]:rounded-xl [&_button]:border [&_button]:p-3 [&_button]:font-medium">
            {ready && state === "Waiting" && <>
              <button onClick={() => setScan(true)}>Scan QR code</button>
              {demo && <button onClick={() => change("Picked up")}>Simulate pickup · Demo</button>}
            </>}
            {state === "Picked up" && <button disabled={!!active} onClick={() => change("Driving")}>
              {active ? "Finish the active session first" : "Start driving · " + minutes + " min"}</button>}
            {state === "Driving" && <button onClick={() => change("Finished")}>End session · {clock}</button>}
            {(state === "Picked up" || state === "Finished") && <button onClick={() => change("Dropped off")}>Mark dropped off</button>}
          </div>
          {details && <div className="mb-3 rounded-xl bg-muted p-3 text-sm">
            <p>Pickup · {demo ? stops[index]?.[2] : "Unavailable"}</p>
            <p>Drop-off · {demo ? stops[index]?.[3] : "Unavailable"}</p>
            <p>Status · {state}</p>
          </div>}
          <button className="w-full rounded-xl bg-primary p-3 text-primary-foreground" aria-expanded={details} onClick={() => setDetails(!details)}>{details ? "Hide details" : "Show details"}</button>
          {(missing || state === "Waiting") && <button disabled={busy} className="mt-2 w-full rounded-xl border p-3" onClick={toggle}>{missing ? "Undo absence" : "Mark as absent"}</button>}
          </>}
          {error && <p role="alert">Couldn’t save attendance. Refresh and try again.</p>}
        </>}
      </dialog>
    </div>
  );
}
