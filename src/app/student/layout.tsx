import "./standalone.css";
import { House, ChartNoAxesColumn, ClipboardCheck, LogOut } from "lucide-react";
import { logout } from "@/app/login/actions";
import { Logo } from "@/components/logo";
import { MobileTabs } from "@/components/shell/mobile-tabs";
import { ServiceWorkerRegister } from "@/components/shell/sw-register";
import { InstallApp } from "./install-app";
import { lessons } from "@/db/schema";
import { Arrival } from "./arrival";

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-student-app="" className="min-h-svh pb-20">
      <ServiceWorkerRegister />
      <header className="border-b bg-card">
        <div className="mx-auto flex h-12 max-w-3xl items-center gap-2 px-4">
          <Logo />
          <div className="ml-auto flex items-center gap-2">
            <InstallApp />
            <form action={logout}>
              <button type="submit" title="Sign out"
                className="flex h-10 items-center gap-2 rounded-full px-2 text-sm font-medium hover:bg-muted">
                <LogOut size={18} aria-hidden="true" />
                <span className="max-sm:sr-only">Sign out</span>
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl p-4">
        <Arrival allowDemo={!("vehicleId" in lessons)} />
        <div className="grid gap-5 pb-6">{children}</div>
      </main>
      <MobileTabs tabs={[
        { href: "/student/home", label: "Home", icon: <House /> },
        { href: "/student/progress", label: "My progress", icon: <ChartNoAxesColumn /> },
        { href: "/student/tests", label: "Tests", icon: <ClipboardCheck /> },
      ]} />
    </div>
  );
}
