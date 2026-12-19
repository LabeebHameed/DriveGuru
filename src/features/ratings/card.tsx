"use client";

import { useRef, useState } from "react";
import { Radar, X } from "lucide-react";
import "./flip.css";
import { LearnerPass } from "./learner-pass";
import { driverCard, saveRatings } from "./actions";
import { axes, grade, keys, scores, type Scores } from "./model";
import { Wheel } from "./wheel";

type Profile = NonNullable<Awaited<ReturnType<typeof driverCard>>>;

export function DriverCard({ lessonId, label = "Driver profile", compact = false }: {
  lessonId?: string; label?: string; compact?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  async function open() {
    setError("");
    setData(null);
    dialog.current?.showModal();
    try {
      const profile = await driverCard(lessonId);
      if (!profile) setError("No profile available for this lesson.");
      setData(profile);
    } catch { setError("Could not load the profile. Please try again."); }
  }
  return <>
    <button type="button" aria-haspopup="dialog" aria-label={label} title={label} onClick={open}
      className={compact ? "grid size-10 shrink-0 place-items-center rounded-full bg-accent-tint text-primary" :
        "inline-flex min-h-10 items-center gap-2 rounded-full bg-accent-tint px-3 text-xs font-semibold text-primary"}>
      <Radar size={17}/>{!compact && label}
    </button>
    <dialog ref={dialog} aria-label="Driving profile" onClose={()=>setData(null)}
      className="dg-profile-dialog m-auto max-h-[92dvh] w-[min(94vw,25rem)] overflow-y-auto rounded-3xl bg-card p-4 text-left text-foreground shadow-xl backdrop:bg-black/60">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Driving profile</h2>
        <button type="button" aria-label="Close profile" onClick={()=>dialog.current?.close()} className="grid size-10 place-items-center rounded-full bg-muted"><X size={18}/></button>
      </div>
      {data ? <ProfileCard profile={data} lessonId={lessonId}/> : <p role="status">{error || "Loading profile…"}</p>}
    </dialog>
  </>;
}

function ProfileCard({ profile, lessonId }: { profile: Profile; lessonId?: string }) {
  const [back, flip] = useState(false);
  const [ratings, setRatings] = useState(profile.ratings);
  const [date, setDate] = useState(profile.date);
  const [editing, edit] = useState(false);
  const [draft, change] = useState<Partial<Scores>>(profile.current ?? {});
  const [saving, save] = useState(false);
  const [message, report] = useState("");
  const [rated, mark] = useState(!!profile.current);

  async function submit() {
    const parsed = scores.safeParse(draft);
    if (!parsed.success || !lessonId || saving) return;
    save(true);
    try {
      if (!await saveRatings(lessonId, parsed.data)) return report("Only the assigned instructor can rate a completed session.");
      setRatings(parsed.data);
      setDate(profile.sessionDate);
      mark(true);
      edit(false);
      flip(true);
      report("Ratings saved.");
    } catch { report("Unable to save. Check your connection and try again."); }
    finally { save(false); }
  }

  const face = "absolute inset-0 flex flex-col items-center justify-center rounded-[22px] dg-pass-face";
  return <>
    <button type="button" aria-pressed={back} onClick={()=>flip(!back)}
      className={"dg-pass mx-auto block w-full max-w-[min(100%,48dvh)] rounded-[22px] text-center"}>
      <span className="dg-pass-rotor">
        <span aria-hidden={back} className={face+" overflow-hidden bg-accent-tint text-primary"}>
          <LearnerPass profile={profile}/>
        </span>
        <span aria-hidden={!back} className={face+" gap-3 bg-primary p-3 text-primary-foreground dg-pass-reverse"}>
          <span className="text-[11px] font-bold tracking-[.22em]">DRIVING STATS</span>
          <Wheel ratings={ratings}/>
          <span className="max-w-full truncate text-sm font-semibold">{profile.name}</span>
          <span className="sr-only">{keys.map(k=>axes[k]+" "+(ratings ? grade(ratings[k]) : "unrated")).join(", ")}. Flip to details</span>
        </span>
      </span>
    </button>
    <p className="mt-3 text-center text-xs text-muted-foreground">{ratings ? date + " IST · A highest, E lowest" : "No ratings yet · Grades appear after assessment"}</p>
    <p className="mt-1 text-center text-xs">{back ? "Tap the wheel to return to details" : "Tap the card to view driving stats"}</p>
    {profile.editable && !editing && <button onClick={()=>{edit(true);report("");}} className="mt-4 w-full rounded-full bg-primary p-3 text-sm font-semibold text-primary-foreground">
      {rated ? "Edit ratings" : "Rate session"} · {profile.sessionDate}
    </button>}
    {editing && <div className="mt-4 grid gap-3">
      <p className="text-sm font-semibold">{profile.sessionDate} IST · E (1) to A (5)</p>
      {keys.map(k=><fieldset key={k}>
        <legend className="mb-1 text-sm font-medium">{axes[k]}</legend>
        <div className="grid grid-cols-5 gap-1">{[1,2,3,4,5].map(n=>
          <button key={n} disabled={saving} aria-pressed={draft[k]===n} onClick={()=>change({...draft,[k]:n})}
            className="h-11 rounded-xl bg-muted font-semibold aria-pressed:bg-primary aria-pressed:text-primary-foreground">{grade(n)}</button>)}</div>
      </fieldset>)}
      <div className="flex gap-2">
        <button disabled={saving} onClick={()=>{change(rated ? ratings! : {}); edit(false);report("");}} className="rounded-full border px-4">Cancel</button>
        <button disabled={saving || !scores.safeParse(draft).success} onClick={submit} className="flex-1 rounded-full bg-primary py-3 font-semibold text-primary-foreground disabled:opacity-50">{saving ? "Saving…" : "Save ratings"}</button>
      </div>
    </div>}
    {message && <p role="status" className="mt-2 text-center text-sm">{message}</p>}
  </>;
}
