"use client";

import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** The round initials button; opens a small menu holding whatever it is given. `parent` marks a guardian session. */
export function AvatarMenu({ initials, name, detail, parent = false, children }: {
  initials: string; name: string; detail?: string; parent?: boolean; children: React.ReactNode;
}) {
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
        className={cn("flex size-10 items-center justify-center rounded-full text-xs font-medium",
          parent ? "bg-primary text-primary-foreground" : "bg-accent-tint text-primary")}>
        {initials}
      </button>
      {open && <div id={menu}
        onClick={event => { if ((event.target as Element).closest("a")) setOpen(false); }}
        className="account-menu absolute top-full right-0 z-30 mt-2 w-56 rounded-2xl border bg-card p-2 shadow-lg">
        {name && <p className="px-3 py-2 text-xs text-muted-foreground">
          <span className="block truncate">{name}</span>
          {detail && <span className="block truncate">{detail}</span>}
        </p>}
        {children}
      </div>}
    </div>
  );
}
