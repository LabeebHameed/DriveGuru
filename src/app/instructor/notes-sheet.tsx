"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { X } from "lucide-react";
import { SKILLS, type SkillKey } from "@/server/domain/skills";
import { buildSkills } from "@/features/instructor/notes";
import { cn } from "@/lib/utils";
import { saveNotes } from "./actions";

const keys = Object.keys(SKILLS) as SkillKey[];

function Stars({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} of 5`} onClick={() => onChange(n)}
          className={cn("grid size-8 place-items-center rounded-full text-xs font-medium", value === n ? "bg-foreground text-background" : "bg-muted text-ink-2")}>{n}</button>
      ))}
    </div>
  );
}

/** After a lesson: tick the skills practised, rate each 1-5, rate the lesson overall and leave remarks. */
export function NotesSheet({ lessonId, name, onClose, onSaved }: { lessonId: string; name: string; onClose: () => void; onSaved: () => void }) {
  const [practised, setPractised] = useState<SkillKey[]>([]);
  const [ratings, setRatings] = useState<Partial<Record<SkillKey, number>>>({});
  const [overall, setOverall] = useState(0);
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  const toggle = (k: SkillKey) => setPractised((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));

  function save() {
    if (!overall) return setError("Give the lesson an overall rating.");
    setError("");
    start(async () => {
      try {
        const message = await saveNotes(lessonId, { skills: buildSkills(practised, ratings), overall, remarks: remarks.trim() || undefined });
        if (message) return setError(message);
        onSaved();
      } catch { setError("Couldn’t save the notes. Check your connection and try again."); }
    });
  }

  return (
    <dialog ref={dialog} aria-label="Lesson notes" onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="m-auto max-h-[92dvh] w-[min(94vw,27rem)] overflow-y-auto rounded-3xl bg-card p-4 text-left text-foreground shadow-xl backdrop:bg-black/60">
      <section className="flex flex-col gap-3.5">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold">How did the lesson go?</h2>
            <p className="truncate text-sm text-muted-foreground">{name}</p>
          </div>
          <button type="button" aria-label="Close notes" onClick={onClose} className="grid size-10 place-items-center rounded-full bg-muted"><X size={18} /></button>
        </div>

        <div>
          <div className="mb-2 text-[11px] text-muted-foreground">What was practised</div>
          <div className="flex flex-wrap gap-1.5">
            {keys.map((k) => (
              <button key={k} type="button" aria-pressed={practised.includes(k)} onClick={() => toggle(k)}
                className={cn("h-8 rounded-full border px-3 text-xs", practised.includes(k) ? "border-foreground bg-foreground font-medium text-background" : "bg-card text-ink-2")}>{SKILLS[k]}</button>
            ))}
          </div>
        </div>

        {practised.length > 0 && (
          <div className="flex flex-col gap-2 rounded-[18px] bg-background px-3.5 py-3">
            {practised.map((k) => (
              <div key={k} className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium">{SKILLS[k]}</span>
                <Stars label={`${SKILLS[k]} rating`} value={ratings[k] ?? 3} onChange={(n) => setRatings((r) => ({ ...r, [k]: n }))} />
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 rounded-[18px] bg-background px-3.5 py-3">
          <span className="text-[13px] font-semibold">Overall</span>
          <Stars label="Overall rating" value={overall} onChange={setOverall} />
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-[11px] text-muted-foreground">Remarks (optional)</span>
          <textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={2000} rows={3} placeholder="Good clutch control, revisit hill starts next time."
            className="resize-none rounded-[18px] border bg-card px-3.5 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </label>

        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
        <div className="flex gap-2">
          <button disabled={pending} onClick={onClose} className="min-h-11 rounded-full border bg-card px-5 text-sm font-medium disabled:opacity-50">Later</button>
          <button disabled={pending} onClick={save} className="min-h-11 flex-1 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">{pending ? "Saving…" : "Save notes"}</button>
        </div>
      </section>
    </dialog>
  );
}
