"use client";

import { FileSignature, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type Props = {
  enrollmentId: string;
  courseName: string;
  terms: { heading: string; text: string }[];
  /** ISO time the form was signed, or null when it still needs a signature. */
  signedAt: string | null;
  signedName: string | null;
  /** A parent is signed in: they can read the form but the learner signs it. */
  guardian: boolean;
};

const signedOn = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export function SignEnrollment({ enrollmentId, courseName, terms, signedAt, signedName, guardian }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [name, setName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<string | null>(signedAt);
  const ready = name.trim().length >= 2 && agreed && !saving;

  async function sign() {
    if (!ready) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/enrollments/${enrollmentId}/sign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signedName: name.trim() }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? "Could not sign. Please try again.");
      setDone(body.enrollment?.signedAt ?? new Date().toISOString());
      dialog.current?.close();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sign. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (done) return <p className="flex items-center gap-2 rounded-[20px] border bg-card px-4 py-3 text-xs text-muted-foreground">
    <FileSignature size={16} aria-hidden="true" className="shrink-0 text-primary" />
    <span>Enrollment form signed on {signedOn.format(new Date(done))}{signedName ? ` · ${signedName}` : ""}</span>
  </p>;

  return <>
    <section aria-label="Enrollment form" className="flex items-center gap-3 rounded-3xl border border-warn/30 bg-warn-tint p-4">
      <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-card"><FileSignature size={20} aria-hidden="true" /></div>
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold tracking-tight">Sign your enrollment form</h2>
        <p className="text-[11px] text-ink-2">{guardian ? "Your child signs this on their own phone." : "Read the terms and sign with your full name."}</p>
      </div>
      <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}
        className="h-9 shrink-0 rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground">
        {guardian ? "Read" : "Review"}
      </button>
    </section>
    <dialog ref={dialog} aria-label="Enrollment form"
      onCancel={event => { if (saving) event.preventDefault(); }}
      className="m-auto max-h-[90svh] w-[min(94vw,30rem)] overflow-y-auto rounded-3xl bg-card p-5 text-left text-sm text-foreground shadow-xl backdrop:bg-black/50">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">Enrollment form</h2>
        <button type="button" disabled={saving} aria-label="Close enrollment form" className="rounded-full bg-muted p-2" onClick={() => dialog.current?.close()}><X size={18} /></button>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{courseName}</p>
      <dl className="my-4 grid gap-3">
        {terms.map(term => <div key={term.heading} className="rounded-2xl bg-background px-3.5 py-3">
          <dt className="text-[11px] text-muted-foreground">{term.heading}</dt>
          <dd className="mt-0.5 text-[13px]">{term.text}</dd>
        </div>)}
      </dl>
      {guardian ? <p role="note" className="rounded-xl bg-muted p-3 text-xs text-ink-2">
        The learner signs this form. Ask them to open the app on their phone.
      </p> : <>
        <label className="grid gap-1 font-medium">Your full name
          <input value={name} onChange={event => setName(event.target.value)} autoComplete="name" maxLength={120} disabled={saving}
            placeholder="Type your full name" className="h-11 min-w-0 rounded-xl border px-3 font-normal" />
        </label>
        <label className="mt-3 flex items-start gap-2 text-xs text-ink-2">
          <input type="checkbox" checked={agreed} disabled={saving} onChange={event => setAgreed(event.target.checked)} className="mt-0.5" />
          I have read the terms above and agree to them.
        </label>
        {error && <p role="alert" className="mt-3 text-bad">{error}</p>}
        <Button className="mt-4 h-11 w-full" disabled={!ready} onClick={sign}>{saving ? "Signing…" : "Sign"}</Button>
      </>}
    </dialog>
  </>;
}
