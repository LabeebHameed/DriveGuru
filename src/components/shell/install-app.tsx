"use client";

import { useEffect, useRef, useState } from "react";

interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallApp() {
  const [installed, setInstalled] = useState(false);
  const pending = useRef<InstallPrompt | null>(null);
  const help = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    function remember(event: Event) {
      event.preventDefault();
      pending.current = event as InstallPrompt;
    }
    function finish() {
      pending.current = null;
      help.current?.close();
      setInstalled(true);
    }
    window.addEventListener("beforeinstallprompt", remember);
    window.addEventListener("appinstalled", finish);
    return () => {
      window.removeEventListener("beforeinstallprompt", remember);
      window.removeEventListener("appinstalled", finish);
    };
  }, []);

  async function install() {
    const prompt = pending.current;
    if (prompt) {
      pending.current = null;
      try {
        const result = await prompt.prompt();
        if (result?.outcome === "accepted") setInstalled(true);
        return;
      } catch {
        // An expired browser prompt can still be replaced by manual installation.
      }
    }
    help.current?.showModal();
  }

  return (
    <>
      {!installed && (
        <button type="button" onClick={install}
          className="inline-flex h-[30px] [@media(display-mode:standalone)]:hidden items-center rounded-full border bg-card px-3 text-xs text-ink-2 hover:bg-muted">
          Install app
        </button>
      )}
      <dialog ref={help} aria-labelledby="install-title"
        className="m-auto w-[min(90vw,24rem)] rounded-3xl bg-card p-6 text-foreground shadow-xl backdrop:bg-black/50">
        <h2 id="install-title" className="text-lg font-semibold">Install DriveGuru</h2>
        <dl className="my-5 grid gap-4 text-sm">
          <div>
            <dt className="font-semibold">iPhone or iPad</dt>
            <dd className="mt-1 text-muted-foreground">Open this page in Safari. Tap Share, then Add to Home Screen.</dd>
          </div>
          <div>
            <dt className="font-semibold">Android or desktop</dt>
            <dd className="mt-1 text-muted-foreground">Open your browser menu and choose Install app or Add to Home screen, if available.</dd>
          </div>
        </dl>
        <form method="dialog">
          <button className="h-11 w-full rounded-full bg-primary text-sm font-medium text-primary-foreground">Close</button>
        </form>
      </dialog>
    </>
  );
}
