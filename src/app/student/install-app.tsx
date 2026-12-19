"use client";

import { Download } from "lucide-react";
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
          className="inline-flex h-9 [@media(display-mode:standalone)]:hidden items-center gap-2 rounded-full bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90">
          <Download size={16} aria-hidden="true" /> Install app
        </button>
      )}
      <dialog ref={help} aria-labelledby="install-title"
        className="m-auto w-[min(90vw,24rem)] rounded-3xl bg-card p-6 text-foreground shadow-xl backdrop:bg-black/50">
        <h2 id="install-title" className="text-lg font-semibold">Install DriveGuru</h2>
        <p className="mt-3 text-sm">On iPhone or iPad, open this page in Safari, tap Share, then Add to Home Screen.</p>
        <p className="mt-3 text-sm">On Android or desktop, open the browser menu and choose Install app or Add to Home screen if available.</p>
        <form method="dialog" className="mt-5 text-right">
          <button className="rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground">Close</button>
        </form>
      </dialog>
    </>
  );
}
