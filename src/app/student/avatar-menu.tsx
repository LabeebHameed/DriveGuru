"use client";

import { useEffect, useId, useRef, useState } from "react";

export function AvatarMenu({ initials, name, children }: { initials: string; name: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menu = useId();

  useEffect(() => {
    if (!open) return;
    function away(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !root.current?.querySelector("dialog[open]")) {
        setOpen(false);
        root.current?.querySelector("button")?.focus();
      }
    }
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button type="button" aria-label="Account menu" aria-expanded={open} aria-controls={open ? menu : undefined}
        onClick={() => setOpen(!open)}
        className="flex size-10 items-center justify-center rounded-full bg-accent-tint text-xs font-medium text-primary">
        {initials}
      </button>
      {open && <div id={menu}
        onClick={event => { if ((event.target as Element).closest("a")) setOpen(false); }}
        className="account-menu absolute top-full right-0 z-30 mt-2 w-56 rounded-2xl border bg-card p-2 shadow-lg">
        {name && <p className="truncate px-3 py-2 text-xs text-muted-foreground">{name}</p>}
        {children}
      </div>}
    </div>
  );
}
