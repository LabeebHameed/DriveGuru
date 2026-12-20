"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Scanner } from "@/features/fleet/scanner";
import { Button } from "@/components/ui/button";
import { arrivalStatus, studentUpdates } from "./actions";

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
  const [mismatch, setMismatch] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const version = useRef(0);

  useEffect(() => {
    let last: string | undefined;
    let polling = false;
    let disposed = false;
    async function poll() {
      if (document.hidden || polling) return;
      polling = true;
      const ticket = version.current;
      try {
        const { status: next, revision } = await studentUpdates();
        if (disposed || ticket !== version.current) return;
        setStatus(next);
        if (!next) setMismatch("");
        setError(false);
        if (last !== undefined && last !== revision) {
          window.dispatchEvent(new Event("driveguru:student-update"));
          router.refresh();
        }
        last = revision;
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
  const nearby = status?.phase === "waiting";
  const open = status?.phase === "prompt" || ((ready || nearby) && status.id !== hiddenId);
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
      if (!result) router.refresh();
      setStatus(result);
      setMismatch(result?.message ?? "");
      setExpired(false);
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

  return <>
    {expired && !status && <p role="alert">Check-in expired. Ask your instructor to resend.</p>}
    {error && !open && <p role="alert">Could not refresh check-in. Retrying…</p>}
    {ready && !open &&
      <Button className="mb-4" onClick={() => setHiddenId("")}>Scan vehicle</Button>}
    <dialog ref={dialog} aria-labelledby="arrival-title" onCancel={event => {
      event.preventDefault();
      if (ready || nearby) setHiddenId(status.id);
      else answer(false);
    }}
      className="m-auto max-h-[90svh] w-[min(92vw,23rem)] rounded-3xl bg-card p-6 text-center text-foreground backdrop:bg-black/50">
      <h2 id="arrival-title" aria-live="polite" className="text-xl font-semibold">
        {nearby ? "Your vehicle is nearby" : ready ? "Scan vehicle sticker" : `${status?.name} has arrived`}
      </h2>
      {nearby ? <>
        <p className="my-4 text-sm text-muted-foreground">{status.name} is approaching your pickup point in a {status.model} · <strong>{status.registration}</strong>.</p>
        <p className="mb-4 rounded-xl bg-muted p-3 text-sm">Wait for the arrival alert before scanning the vehicle QR code.</p>
        <Button className="w-full" onClick={() => setHiddenId(status.id)}>Got it</Button>
      </> : ready ? <>
        <p className="mt-2 text-sm">{status.model} · <strong>{status.registration}</strong></p>
        {busy ? <p role="status" className="my-5">Checking vehicle…</p> :
          mismatch ? (
            <div className="mt-4">
              <p role="alert" className="mb-3 rounded-xl bg-bad-tint p-3 text-sm text-bad">
                {mismatch}
              </p>
              <Button onClick={() => setMismatch("")}>Scan again</Button>
            </div>
          ) : open && <Scanner key={status.id}
            accept={code => run({ kind: "scan", id: status.id, code })} />}
        <p className="mt-3 text-sm text-muted-foreground">Check-in expires in <Countdown expires={status.expires} /></p>
        <Button variant="outline" className="mt-3 w-full" onClick={() => setHiddenId(status.id)}>Close scanner</Button>
      </> : <>
        <p className="my-4">Ready to scan the sticker on {status?.model} · {status?.registration}?</p>
        <div className="grid grid-cols-2 gap-3">
          <Button disabled={busy} variant="outline" onClick={() => answer(false)}>Decline</Button>
          <Button disabled={busy} onClick={() => answer(true)}>Scan QR</Button>
        </div>
      </>}
      {error && <p role="alert">Could not update check-in. Please try again.</p>}
    </dialog>
  </>;
}
