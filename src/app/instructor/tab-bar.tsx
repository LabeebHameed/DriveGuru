"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

const tabs = [["Home", "/instructor"], ["Vehicle", "/instructor?tab=vehicle"]] as const;

/** Floating pill tab bar. With `onSelect` the tabs switch in place; without it they link (profile and vehicle detail pages). */
export function TabBar({ active, onSelect }: { active?: "Home" | "Vehicle"; onSelect?: (tab: "Home" | "Vehicle") => void }) {
  return (
    <nav aria-label="Main" className="fixed bottom-[max(18px,env(safe-area-inset-bottom))] left-1/2 z-20 flex -translate-x-1/2 gap-1 rounded-full bg-card p-[5px] shadow-[0_10px_30px_-10px_rgb(0_0_0/0.25),0_0_0_1px_var(--line)]">
      {tabs.map(([name, href]) => {
        const cls = cn("flex h-10 items-center rounded-full px-4 text-xs", name === active ? "bg-foreground font-medium text-background" : "text-ink-2");
        return onSelect
          ? <button key={name} aria-current={name === active ? "page" : undefined} className={cls} onClick={() => onSelect(name)}>{name}</button>
          : <Link key={name} href={href} aria-current={name === active ? "page" : undefined} className={cls}>{name}</Link>;
      })}
    </nav>
  );
}
