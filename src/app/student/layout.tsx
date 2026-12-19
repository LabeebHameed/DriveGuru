import { DriverCard } from "@/features/ratings/card";
import "./standalone.css";
import { LogOut } from "lucide-react";
import { requireRole } from "@/server/auth/session";
import { getActiveCourse } from "@/features/student/queries";
import { getStudentName } from "@/features/student/profile";
import { initials } from "@/features/student/initials";
import { logout } from "@/app/login/actions";
import { MobileTabs } from "@/components/shell/mobile-tabs";
import { ServiceWorkerRegister } from "@/components/shell/sw-register";
import { Arrival } from "./arrival";
import { AvatarMenu } from "./avatar-menu";
import { HeaderTitle } from "./header-title";
import { InstallApp } from "./install-app";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const { sub } = await requireRole("student");
  const [course, name] = await Promise.all([getActiveCourse(sub), getStudentName(sub)]);
  const refresher = course?.lessonCount === null;
  return (
    <div data-student-app="" className={refresher ? "min-h-svh" : "min-h-svh pb-28"}>
      <ServiceWorkerRegister />
      <header className="mx-auto flex h-16 max-w-md items-center justify-between px-4 pt-2">
        <HeaderTitle />
        <div className="flex items-center gap-2">
          <InstallApp />
          <AvatarMenu initials={initials(name)} name={name}>
            <DriverCard />
            <form action={logout}>
              <button type="submit"
                className="flex h-10 w-full items-center gap-2 rounded-xl px-3 text-sm font-medium hover:bg-muted">
                <LogOut size={16} aria-hidden="true" /> Sign out
              </button>
            </form>
          </AvatarMenu>
        </div>
      </header>
      <main className="mx-auto max-w-md px-4">
        <Arrival />
        <div className="grid gap-3 pb-6">{children}</div>
      </main>
      {!refresher && <MobileTabs tabs={[
        { href: "/student/home", label: "Home" },
        { href: "/student/progress", label: "Progress" },
        { href: "/student/tests", label: "Tests" },
      ]} />}
    </div>
  );
}
