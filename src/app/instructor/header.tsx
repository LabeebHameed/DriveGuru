import Link from "next/link";
import type { ReactNode } from "react";
import { ThemeSwitch } from "@/components/shell/driving-app";
import { Logo } from "@/components/logo";
import { NotificationInbox } from "@/components/notifications/inbox";
import { initials } from "@/features/instructor/route-view";
import { InstallApp } from "@/components/shell/install-app";

/** The instructor app's top bar: logo, then Install, extra controls (`children`), theme, notification inbox and the profile avatar. */
export function Header({ name, children }: { name: string; children?: ReactNode }) {
  return (
    <header className="flex h-16 items-center justify-between pt-2">
      <Logo />
      <div className="flex items-center gap-2">
        <InstallApp />
        {children}
        <ThemeSwitch />
        <NotificationInbox />
        <Link href="/instructor/profile" aria-label="Instructor account"
          className="grid size-[30px] place-items-center rounded-full bg-foreground text-[11px] font-medium text-background">
          {initials(name)}
        </Link>
      </div>
    </header>
  );
}
