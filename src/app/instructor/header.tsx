import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { initials } from "@/features/instructor/route-view";
import { InstallPill } from "./install";

/** The instructor app's top bar: logo (or a page title), Install pill, extra controls and the profile avatar. */
export function Header({ name, title, children }: { name: string; title?: string; children?: ReactNode }) {
  return (
    <header className="flex h-16 items-center justify-between pt-2">
      {title ? <h1 className="text-xl font-semibold tracking-tight">{title}</h1> : <Logo />}
      <div className="flex items-center gap-2">
        <InstallPill />
        {children}
        <Link href="/instructor/profile" aria-label="Profile"
          className="grid size-[30px] place-items-center rounded-full bg-foreground text-[11px] font-medium text-background">
          {initials(name)}
        </Link>
      </div>
    </header>
  );
}
