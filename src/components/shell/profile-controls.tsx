"use client";

import { useId, useRef } from "react";
import { LogOut, Moon, Sun } from "lucide-react";
import { logout } from "@/app/login/actions";
import { useAppearance } from "./driving-app";

export function Appearance() {
  const { night, toggle } = useAppearance();
  return <div className="appearance">
    <span>Appearance</span>
    <div className="profile-switch" role="group" aria-label="Appearance">
      <button aria-pressed={!night} onClick={() => night && toggle()}><Sun/>Light</button>
      <button aria-pressed={night} onClick={() => !night && toggle()}><Moon/>Dark</button>
    </div>
  </div>;
}

export function SignOut() {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  return <>
    <button className="sign-out" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <LogOut size={17}/>Sign out
    </button>
    <dialog ref={dialog} aria-labelledby={id} className="m-auto w-[min(92vw,24rem)] rounded-3xl bg-card p-6">
      <h2 id={id} className="text-lg font-semibold">Sign out of DriveGuru?</h2>
      <p className="mt-2 text-sm text-muted-foreground">This ends your session on this device.</p>
      <form action={logout} className="mt-6 flex justify-end gap-2 text-sm font-medium">
        <button type="button" className="rounded-full bg-muted px-5" onClick={() => dialog.current?.close()}>Cancel</button>
        <button className="h-11 rounded-full bg-primary px-5 text-primary-foreground">Sign out</button>
      </form>
    </dialog>
  </>;
}
