"use client";

import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatInr } from "@/lib/format";
import { lessonTime, schoolDay } from "@/features/student/report";
import { startTime, timeRange, type Slot } from "@/features/student/schedule";

type Props = {
  enrollmentId: string;
  durationMinutes: number;
  /** What the next lesson costs when it is not part of the course (extra or pay-per-lesson); null when included. */
  priceInr: number | null;
  refresher: boolean;
  className?: string;
};

/** Pick a free time and book a new lesson on the learner's own enrollment (GET /api/availability, POST /api/lessons). */
export function BookLesson({ enrollmentId, durationMinutes, priceInr, refresher, className }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [day, setDay] = useState(schoolDay(new Date()));
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selected, setSelected] = useState<Slot>();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [booked, setBooked] = useState<{ when: string; instructor: string; invoiced: boolean } | null>(null);
  const generation = useRef(0);

  async function load(date: string) {
    const ticket = ++generation.current;
    setDay(date);
    setSelected(undefined);
    setSlots([]);
    setError("");
    setLoading(true);
    try {
      const query = new URLSearchParams({ date, enrollmentId });
      const response = await fetch("/api/availability?" + query, { cache: "no-store" });
      if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) {
        throw new Error("School availability is unavailable. Please try again later.");
      }
      const body = (await response.json()) as { slots: Slot[] };
      if (ticket !== generation.current) return;
      // The API lists the learner's preferred instructor and car first for each start; keep that one.
      const times = new Map<number, Slot>();
      for (const slot of body.slots) {
        const time = Date.parse(slot.startsAt);
        if (time > Date.now() && schoolDay(new Date(time)) === date && !times.has(time)) times.set(time, slot);
      }
      setSlots([...times.values()].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)));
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
      const response = await fetch("/api/lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enrollmentId, startsAt: selected.startsAt, instructorId: selected.instructorId, vehicleId: selected.vehicleId }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? "Could not book this time. Refresh the times and choose again.");
      setBooked({ when: lessonTime(new Date(selected.startsAt)) + " IST", instructor: selected.instructorName, invoiced: !!body.invoiceId });
    } catch (e) {
      setSelected(undefined);
      setError(e instanceof Error ? e.message : "Could not book this time.");
      void load(day);
    } finally {
      setSaving(false);
    }
  }

  const price = priceInr === null ? null : formatInr(priceInr);
  const priceNote = price && (refresher ? `${price} per lesson` : `Extra lesson · ${price}`);

  return <>
    <button type="button" aria-haspopup="dialog" className={cn("inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-[13px] font-medium text-primary-foreground", className)}
      onClick={() => {
        setBooked(null);
        dialog.current?.showModal();
        void load(day < schoolDay(new Date()) ? schoolDay(new Date()) : day);
      }}>
      <Plus size={15} aria-hidden="true" /> Book a lesson
    </button>
    <dialog ref={dialog} aria-label="Book a lesson"
      onCancel={event => { if (saving) event.preventDefault(); }}
      onClose={() => { generation.current++; if (booked) router.refresh(); }}
      className="m-auto max-h-[90svh] w-[min(94vw,30rem)] rounded-3xl bg-card p-5 text-left text-sm text-foreground shadow-xl backdrop:bg-black/50">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">{booked ? "Lesson booked" : "Book a lesson"}</h2>
        <button type="button" disabled={saving} aria-label="Close booking" className="rounded-full bg-muted p-2" onClick={() => dialog.current?.close()}><X size={18} /></button>
      </div>
      {booked ? <>
        <p role="status" className="my-4 rounded-xl bg-accent-tint p-4 text-primary">
          {booked.when} · {booked.instructor}
          {booked.invoiced && priceNote && <span className="mt-1 block text-xs">{priceNote} · added to your invoices</span>}
        </p>
        <Button className="w-full" onClick={() => dialog.current?.close()}>Done</Button>
      </> : <>
        <label className="mt-3 grid gap-1 font-medium">Date
          <input type="date" disabled={saving} min={schoolDay(new Date())} value={day}
            onChange={event => event.target.value && load(event.target.value)} className="h-11 min-w-0 rounded-xl border px-3 font-normal" />
        </label>
        {priceNote && <p className="mt-3 rounded-xl bg-warn-tint px-3 py-2 text-xs text-warn">
          {refresher ? "Refresher lessons are paid per lesson" : "This lesson is beyond your course"}: {priceNote}. It is invoiced when you book.
        </p>}
        <div className="my-4">
          {loading ? <p role="status">Checking free times…</p> : error ? <>
            <p className="mb-2 text-bad" role="alert">{error}</p>
            <Button variant="outline" onClick={() => load(day)}>Refresh times</Button>
          </> : <>
            <p className="mb-2 font-medium">Free starts · IST · {durationMinutes} min</p>
            {!slots.length && <p>No free times. Try another date.</p>}
            <div className="grid max-h-[28svh] grid-cols-3 gap-2 overflow-y-auto p-1 sm:grid-cols-4">
              {slots.map(slot => <button key={slot.startsAt} type="button" disabled={saving}
                aria-pressed={selected === slot} onClick={() => setSelected(slot)}
                className="min-h-11 rounded-xl border text-xs font-medium tabular-nums hover:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground">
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
          {saving ? "Booking…" : priceNote ? `Book lesson · ${price}` : "Book lesson"}
        </Button>
      </>}
    </dialog>
  </>;
}
