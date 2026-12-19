import Link from "next/link";
import { ThemeSwitch } from "@/components/shell/driving-app";
import { Logo } from "@/components/logo";
import { initials } from "@/features/instructor/route-view";
import { InstallApp } from "@/components/shell/install-app";

export function Header({ name }: { name: string }) {
  return (
    <header className="flex h-16 items-center justify-between pt-2">
      <Logo />
      <div className="flex items-center gap-2">
        <InstallApp />
        <ThemeSwitch />
        <Link href="/instructor/profile" aria-label="Instructor account"
          className="grid size-[30px] place-items-center rounded-full bg-foreground text-[11px] font-medium text-background">
          {initials(name)}
        </Link>
      </div>
    </header>
  );
}
