"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { CarFront, CircleCheck, ScanLine } from "lucide-react";
import Image from "next/image";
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

export function Arrival() {
  const [status, setStatus] = useState<Status>(null);
  const [hiddenId, setHiddenId] = useState("");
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
        setStatus(next);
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
  }, [router]);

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
      setStatus(result);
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
  const showDemo = process.env.NODE_ENV === "development" && (status?.demo || (!status && home));

  return <>
    {showDemo && !open && (
      <section className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4">
        <div role="status">
          <p className="text-xs font-medium text-primary">Verification demo</p>
          <p className="font-medium">
            {started ? `Class started with ${status.name}` :
              declined ? "You declined the pickup." :
              ready ? "Waiting for a scan" :
              expired ? "QR code expired" : "Try a lesson check-in"}
          </p>
          {started && <p className="text-xs text-muted-foreground">Demo only · Your lesson count hasn’t changed.</p>}
        </div>
        {started ? (
          <Button disabled={busy} variant="outline" onClick={() => run({ kind: "reset", id: status.id })}>
            <CircleCheck /> Reset demo
          </Button>
        ) : ready ? (
          <Button onClick={() => setHiddenId("")}><ScanLine /> Show lesson QR</Button>
        ) : (
          <Button disabled={busy} onClick={() => run({ kind: "start" })}>
            <CarFront /> {declined || expired ? "Try again" : "Simulate arrival"}
          </Button>
        )}
      </section>
    )}
    {!status?.demo && started && <p role="status" className="mb-4 rounded-xl bg-accent-tint p-4 text-primary">Class started with {status.name}</p>}
    {error && !open && <p role="alert">Could not refresh check-in. Retrying…</p>}
    {!showDemo && ready && !open &&
      <Button className="mb-4" onClick={() => setHiddenId("")}>Show lesson QR</Button>}
    <dialog ref={dialog} aria-labelledby="arrival-title" onCancel={event => {
      event.preventDefault();
      if (ready) setHiddenId(status.id);
      else answer(false);
    }}
      className="m-auto max-h-[90svh] w-[min(92vw,23rem)] rounded-3xl bg-card p-6 text-center text-foreground backdrop:bg-black/50">
      {status?.demo && <p className="mb-2 text-xs font-medium text-primary">Verification demo</p>}
      <h2 id="arrival-title" aria-live="polite" className="text-xl font-semibold">
        {ready ? "Your lesson QR" : `${status?.name} has arrived`}
      </h2>
      {ready && status.image ? <>
        <Image className="mx-auto" unoptimized src={status.image} width={264} height={264} alt="One-time lesson QR code" />
        <p className="text-sm">Show {status.name} this code. Expires in <Countdown expires={status.expires} /></p>
        {status.demo && <Button className="mt-5 w-full" disabled={busy} onClick={() => run({ kind: "scan", id: status.id })}>
          <ScanLine /> Simulate instructor scan
        </Button>}
        <Button variant="outline" className="mt-3 w-full" onClick={() => setHiddenId(status.id)}>Hide code</Button>
      </> : <>
        <p className="my-4">Are you ready to start your lesson?</p>
        <div className="grid grid-cols-2 gap-3">
          <Button disabled={busy} variant="outline" onClick={() => answer(false)}>No</Button>
          <Button disabled={busy} onClick={() => answer(true)}>Yes</Button>
        </div>
      </>}
      {error && <p role="alert">Could not update check-in. Please try again.</p>}
    </dialog>
  </>;
}
