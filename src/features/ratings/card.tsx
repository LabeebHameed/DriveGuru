"use client";

import { useEffect, useRef, useState } from "react";
import { IdCard, Radar, X } from "lucide-react";

import { LearnerPass } from "./learner-pass";
import { driverCard, saveRatings } from "./actions";
import { axes, keys, scores, type Scores } from "./model";
import { RatingInput } from "./rating-input";
import { Wheel } from "./wheel";

type Profile = NonNullable<Awaited<ReturnType<typeof driverCard>>>;

export function DriverCard({ lessonId, label = "Driver profile", compact = false, passFirst = false }: {
  lessonId?: string; label?: string; compact?: boolean; passFirst?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    // The student dashboard already checks for changes. Reuse it for an open graph.
    let disposed = false;
    async function refreshGraph() {
      if (!dialog.current?.open) return;
      try {
        const updated = await driverCard(lessonId);
        if (!disposed && updated && dialog.current?.open) setData(updated);
      } catch { /* Preserve the last saved scores if the network drops. */ }
    }
    window.addEventListener("driveguru:student-update", refreshGraph);
    return () => {
      disposed = true;
      window.removeEventListener("driveguru:student-update", refreshGraph);
    };
  }, [lessonId]);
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
      {passFirst ? <IdCard size={17}/> : <Radar size={17}/>}{!compact && label}
    </button>
    <dialog ref={dialog} aria-label="Driving profile" onClose={()=>setData(null)}
      className="dg-profile-dialog m-auto max-h-[92dvh] w-[min(94vw,27rem)] overflow-y-auto rounded-3xl bg-card p-4 text-left text-foreground shadow-xl backdrop:bg-black/60">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Driving profile</h2>
        <button type="button" aria-label="Close profile" onClick={()=>dialog.current?.close()} className="grid size-10 place-items-center rounded-full bg-muted"><X size={18}/></button>
      </div>
      {data ? <ProfileCard passFirst={passFirst} profile={data} lessonId={lessonId}/> : <p role="status">{error || "Loading profile…"}</p>}
    </dialog>
  </>;
}

function ProfileCard({ profile, lessonId, passFirst }: { profile: Profile; lessonId?: string; passFirst: boolean }) {
  const [stats, showStats] = useState(!passFirst);
  const [saved, setSaved] = useState<Scores | null>(null);
  const ratings = saved ?? profile.ratings;
  const date = saved ? profile.sessionDate : profile.date;
  const [editing, edit] = useState(profile.editable);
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
      setSaved(parsed.data);
      mark(true);
      edit(false);
      showStats(true);
      report("Ratings saved.");
    } catch { report("Unable to save. Check your connection and try again."); }
    finally { save(false); }
  }

  return <>
    {!editing && <>
      <div role="group" aria-label="Profile view" className="profile-switch mb-4">
        <button aria-pressed={stats} onClick={() => showStats(true)}>Driving stats</button>
        <button aria-pressed={!stats} onClick={() => showStats(false)}>Learner pass</button>
      </div>
      {stats ? <>
        <p className="text-center text-lg font-semibold wrap-anywhere">{profile.name}</p>
        <p className="text-center text-sm text-muted-foreground">{profile.course}</p>
        <div className="mx-auto my-3 max-w-[min(100%,36dvh)]">
          <Wheel ratings={ratings}/>
          <span className="sr-only">{keys.map(k=>axes[k]+" "+(ratings ? ratings[k] + " out of 5" : "unrated")).join(", ")}</span>
        </div>
        <p className="text-center text-sm text-muted-foreground">{ratings ? date + " IST · 1 lowest, 5 highest" : "No ratings yet. Scores appear after assessment."}</p>
      </> : <LearnerPass profile={profile}/>}
    </>}
    {profile.editable && !editing && <button onClick={()=>{edit(true);report("");}} className="mt-4 w-full rounded-full bg-primary p-3 text-sm font-semibold text-primary-foreground">
      {rated ? "Edit ratings" : "Rate session"} · {profile.sessionDate}
    </button>}
    {editing && <div className="rating-editor grid gap-3">
      <div><p className="font-semibold">{profile.name}</p>
        <p className="text-sm text-muted-foreground">{profile.sessionDate} IST</p></div>
      <RatingInput draft={draft} disabled={saving} onChange={change} onFinish={submit}
        onExit={() => { change(rated ? ratings! : {}); edit(false); report(""); }}/>
    </div>}
    {message && <p role="status" className="mt-2 text-center text-sm">{message}</p>}
  </>;
}
