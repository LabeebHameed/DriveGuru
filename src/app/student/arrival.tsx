"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { CarFront, CircleCheck, ScanLine } from "lucide-react";
import { VehicleScanner } from "./vehicle-scanner";
import { Button } from "@/components/ui/button";
import { arrivalStatus } from "./actions";

type Status = Awaited<ReturnType<typeof arrivalStatus>>;
type Command = NonNullable<Parameters<typeof arrivalStatus>[0]>;

function Countdown({ expires }: { expires: number }) {
  const [seconds, setSeconds] = useState(() => Math.ceil((expires - Date.now()) / 1000));
  useEffect(() => {
    const timer = setInterval(() => setSeconds(Math.max(0, Math.ceil((expires - Date.now()) / 1000))), 1000);
    return () => clearInterval(timer);
  }, [expires]);
  return <span className="font-medium tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>;
}

export function Arrival({ allowDemo }: { allowDemo: boolean }) {
  const [status, setStatus] = useState<Status>(null);
  const [hiddenId, setHiddenId] = useState("");
  const [mismatch, setMismatch] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const home = usePathname() === "/student/home";
  const version = useRef(0);

  useEffect(() => {
    let last = "";
    let polling = false;
    let disposed = false;
    async function poll() {
      if (document.hidden || polling) return;
      polling = true;
      const ticket = version.current;
      try {
        const next = await arrivalStatus();
        if (disposed || ticket !== version.current) return;
        setStatus(next?.demo && !allowDemo ? null : next);
        setError(false);
        const key = next && !next.demo ? next.id + next.phase : "";
        if (last !== key) router.refresh();
        last = key;
      } catch {
        if (!disposed && ticket === version.current) setError(true);
      } finally {
        polling = false;
      }
    }
    void poll();
    const timer = setInterval(poll, 5000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      disposed = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [router, allowDemo]);

  const ready = status?.phase === "ready";
  const open = status?.phase === "prompt" || (ready && status.id !== hiddenId);
  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => {
      setStatus(null);
      setExpired(status.phase === "ready");
    }, Math.max(0, status.expires - Date.now()));
    return () => clearTimeout(timer);
  }, [status]);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  async function run(command: Command) {
    if (busy) return;
    setBusy(true);
    const ticket = ++version.current;
    try {
      const result = await arrivalStatus(command);
      if (ticket !== version.current) return;
      if (result?.accepted) { setStatus(null); router.refresh(); return; }
      setStatus(result);
      setMismatch(result?.mismatch ? result.id : "");
      setExpired(!result && command.kind === "scan");
      setError(false);
    } catch {
      setError(true);
    } finally {
      version.current++;
      setBusy(false);
    }
  }

  function answer(yes: boolean) {
    if (status) void run({ kind: "answer", id: status.id, yes });
  }

  const started = status?.phase === "started";
  const declined = status?.phase === "declined";
  const showDemo = allowDemo && process.env.NODE_ENV === "development" && (status?.demo || (!status && home));

  return <>
    {showDemo && !open && (
      <section className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4">
        <div role="status">
          <p className="text-xs font-medium text-primary">Verification demo</p>
          <p className="font-medium">
            {started ? `Vehicle verified · Class started with ${status.name}` :
              declined ? "You declined the pickup." :
              ready ? "Waiting for a scan" :
              expired ? "Check-in expired or assignment changed" : "Try a lesson check-in"}
          </p>
          {started && <p className="text-xs text-muted-foreground">Demo only · Your lesson count hasn’t changed.</p>}
        </div>
        {started ? (
          <Button disabled={busy} variant="outline" onClick={() => run({ kind: "reset", id: status.id })}>
            <CircleCheck /> Reset demo
          </Button>
        ) : ready ? (
          <Button onClick={() => setHiddenId("")}><ScanLine /> Scan vehicle</Button>
        ) : (
          <Button disabled={busy} onClick={() => run({ kind: "start" })}>
            <CarFront /> {declined || expired ? "Try again" : "Simulate arrival"}
          </Button>
        )}
      </section>
    )}
    {!status?.demo && declined && <Button onClick={() => run({kind:"retry",id:status.id})}>Retry pickup</Button>}
    {!status?.demo && started && <p role="status" className="mb-4 rounded-xl bg-accent-tint p-4 text-primary">{status.registration} verified · Class started with {status.name}</p>}
    {expired && !showDemo && <p role="alert">Check-in expired or vehicle changed. Ask your instructor to resend.</p>}
    {error && !open && <p role="alert">Could not refresh check-in. Retrying…</p>}
    {!showDemo && ready && !open &&
      <Button className="mb-4" onClick={() => setHiddenId("")}>Scan vehicle</Button>}
    <dialog ref={dialog} aria-labelledby="arrival-title" onCancel={event => {
      event.preventDefault();
      if (ready) setHiddenId(status.id);
      else answer(false);
    }}
      className="m-auto max-h-[90svh] w-[min(92vw,23rem)] rounded-3xl bg-card p-6 text-center text-foreground backdrop:bg-black/50">
      {status?.demo && <p className="mb-2 text-xs font-medium text-primary">Verification demo</p>}
      <h2 id="arrival-title" aria-live="polite" className="text-xl font-semibold">
        {ready ? "Scan vehicle sticker" : `${status?.name} has arrived`}
      </h2>
      {ready ? <>
        <p className="mt-2 text-sm">{status.model} · <strong>{status.registration}</strong></p>
        {busy ? <p role="status" className="my-5">Checking vehicle…</p> :
          mismatch === status.id ? (
            <div className="mt-4">
              <p role="alert" className="mb-3 rounded-xl bg-bad-tint p-3 text-sm text-bad">
                {status.message || "Vehicle mismatch. Check the registration and scan the assigned vehicle."}
              </p>
              <Button onClick={() => setMismatch("")}>Scan again</Button>
            </div>
          ) : open && <VehicleScanner key={status.id} demo={status.demo}
            scan={code => run({ kind: "scan", id: status.id, code })} />}
        <p className="mt-3 text-xs">Check-in expires in <Countdown expires={status.expires} /></p>
        <Button variant="outline" className="mt-3 w-full" onClick={() => setHiddenId(status.id)}>Close scanner</Button>
      </> : <>
        <p className="my-4">Ready to scan the sticker on {status?.model} · {status?.registration}?</p>
        <div className="grid grid-cols-2 gap-3">
          <Button disabled={busy} variant="outline" onClick={() => answer(false)}>No</Button>
          <Button disabled={busy} onClick={() => answer(true)}>Yes</Button>
        </div>
      </>}
      {error && <p role="alert">Could not update check-in. Please try again.</p>}
    </dialog>
  </>;
}
