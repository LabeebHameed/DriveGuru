"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { lessonTime, schoolDay } from "@/features/student/report";
import { choices, startTime, timeRange, type Slot } from "@/features/student/schedule";
import { scheduleOptions } from "./scheduling";

type Lesson = { id: string; startsAt: Date; durationMinutes: number; instructor: string };

async function available(lesson: Lesson, day: string) {
  const original = lesson.startsAt.toISOString();
  const result = await scheduleOptions({ id: lesson.id, original, day });
  if (result.mode === "error") throw new Error(result.message);
  if (result.mode === "local") return { local: true, slots: result.slots };
  if (result.mode !== "school") throw new Error("Please reload your schedule.");

  const query = new URLSearchParams({ date: day, enrollmentId: result.enrollmentId });
  const response = await fetch("/api/availability?" + query, { cache: "no-store" });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("School availability is unavailable. Please try again later.");
  }
  const { slots } = await response.json();
  return { local: false, slots: choices(slots, { startsAt: original, durationMinutes: lesson.durationMinutes },
    result.busy, day, Date.now()) };
}

export function Reschedule({ lesson, className }: { lesson: Lesson; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [day, setDay] = useState(schoolDay(lesson.startsAt));
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selected, setSelected] = useState<Slot>();
  const [local, setLocal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const generation = useRef(0);

  async function load(date: string) {
    const ticket = ++generation.current;
    setDay(date);
    setSelected(undefined);
    setSlots([]);
    setError("");
    setLoading(true);
    try {
      const result = await available(lesson, date);
      if (ticket !== generation.current) return;
      setLocal(result.local);
      setSlots(result.slots);
    } catch (e) {
      if (ticket === generation.current) setError(e instanceof Error ? e.message : "Could not load times.");
    } finally {
      if (ticket === generation.current) setLoading(false);
    }
  }

  async function confirm() {
    if (!selected || saving) return;
    setSaving(true);
    setError("");
    try {
      if (local) {
        const result = await scheduleOptions({ id: lesson.id, day, original: lesson.startsAt.toISOString(),
          localMove: selected.startsAt });
        if (result.mode !== "saved") throw new Error(result.mode === "error" ? result.message : "Reload your schedule.");
      } else {
        const latest = await available(lesson, day);
        const slot = latest.slots.find(s => s.startsAt === selected.startsAt &&
          s.instructorId === selected.instructorId && s.vehicleId === selected.vehicleId);
        if (!slot || latest.local) throw new Error("This slot has changed. Refresh the times and choose again.");
        const response = await fetch("/api/lessons/" + lesson.id, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "move", startsAt: slot.startsAt,
            instructorId: slot.instructorId, vehicleId: slot.vehicleId }),
        });
        const body = await response.json();
        if (!response.ok || body.lesson?.id !== lesson.id) {
          throw new Error(body.error ?? "Could not confirm this time. Refresh your schedule.");
        }
      }
      setSaved(lessonTime(new Date(selected.startsAt)) + " IST · " + selected.instructorName);
    } catch (e) {
      setSelected(undefined);
      setSlots([]);
      setError(e instanceof Error ? e.message : "Could not confirm. Refresh your schedule.");
    } finally {
      setSaving(false);
    }
  }

  return <>
    <button type="button" aria-haspopup="dialog" className={cn("inline-flex h-8 items-center justify-center rounded-full border bg-card px-3 text-xs hover:bg-muted", className)}
      onClick={() => {
        setSaved("");
        dialog.current?.showModal();
        void load(schoolDay(lesson.startsAt));
      }}>
      Reschedule
    </button>
    <dialog ref={dialog} aria-label="Change lesson time"
      onCancel={event => { if (saving) event.preventDefault(); }}
      onClose={() => { generation.current++; if (saved) router.refresh(); }}
      className="m-auto max-h-[90svh] w-[min(94vw,30rem)] rounded-3xl bg-card p-5 text-left text-sm text-foreground shadow-xl backdrop:bg-black/50">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">{saved ? "Lesson rescheduled" : "Change lesson time"}</h2>
        <button disabled={saving} aria-label="Close schedule" className="rounded-full bg-muted p-2" onClick={() => dialog.current?.close()}><X size={18} /></button>
      </div>
      {saved ? <>
        <p role="status" className="my-4 rounded-xl bg-accent-tint p-4 text-primary">{saved}</p>
        <Button className="w-full" onClick={() => dialog.current?.close()}>Done</Button>
      </> : <>
        <div className="my-4 rounded-2xl bg-muted px-4 py-3"><p className="text-xs text-muted-foreground">Current lesson · {lesson.instructor}</p><p className="mt-1 font-medium">{lessonTime(lesson.startsAt)} IST</p></div>
        <label className="grid gap-1 font-medium">New date
          <input type="date" required disabled={saving} min={schoolDay(new Date())} value={day}
            onChange={event => load(event.target.value)} className="h-11 min-w-0 rounded-xl border px-3" />
        </label>
        <div className="my-4">
          {loading ? <p role="status">Checking available times…</p> : error ? <>
            <p className="mb-2 text-bad" role="alert">{error}</p>
            <Button variant="outline" onClick={() => load(day)}>Refresh times</Button>
          </> : <>
            <p className="mb-2 font-medium">Start time (IST) · {lesson.durationMinutes} min</p>
            {local && <p className="mb-2 text-xs text-muted-foreground">Available with your current instructor</p>}
            {!slots.length && <p>No times available. Try another date.</p>}
            <div className="lesson-slots grid grid-cols-3 gap-2 overflow-y-auto p-1 sm:grid-cols-4">
              {slots.map(slot => <button key={slot.startsAt} disabled={saving}
                aria-pressed={selected === slot} onClick={() => setSelected(slot)}
                className="min-h-11 rounded-xl border text-[13px] font-medium tabular-nums hover:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground">
                {startTime(new Date(slot.startsAt))}
              </button>)}
            </div>
          </>}
        </div>
        {selected && <div className="mb-3 rounded-xl bg-accent-tint p-3 text-primary" role="status">
          <strong>{timeRange(new Date(selected.startsAt), selected.durationMinutes)} IST</strong>
          <p>Instructor · {selected.instructorName}</p>
        </div>}
        <Button className="h-11 w-full" disabled={!selected || saving || loading} onClick={confirm}>
          {saving ? "Saving…" : "Confirm new time"}
        </Button>
      </>}
    </dialog>
  </>;
}
