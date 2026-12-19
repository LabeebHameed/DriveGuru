"use client";

import { useEffect, useId, useRef, useState } from "react";

/** The round initials button; opens a small menu holding whatever it is given (Sign out). */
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
      if (event.key === "Escape") setOpen(false);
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
      <button type="button" aria-label="Account menu" aria-haspopup="true" aria-expanded={open} aria-controls={menu}
        onClick={() => setOpen(value => !value)}
        className="flex size-[30px] items-center justify-center rounded-full bg-foreground text-[11px] font-medium text-background">
        {initials}
      </button>
      {open && <div id={menu} className="absolute top-full right-0 z-20 mt-2 w-48 rounded-2xl border bg-popover p-1.5 shadow-lg">
        {name && <p className="truncate px-3 py-2 text-xs text-muted-foreground">{name}</p>}
        {children}
      </div>}
    </div>
  );
}
