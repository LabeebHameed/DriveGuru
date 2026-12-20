import type { Viewport } from "next";
import { DriverCard } from "@/features/ratings/card";
import "./standalone.css";
import Link from "next/link";
import { ReceiptText, UserRound } from "lucide-react";
import { isGuardian, requireRole } from "@/server/auth/session";
import { getActiveCourse } from "@/features/student/queries";
import { getGuardianName, getStudentProfile } from "@/features/student/profile";
import { initials } from "@/features/student/initials";
import { SignOut } from "@/components/shell/profile-controls";
import { DrivingNav } from "@/components/shell/driving-nav";
import { NotificationInbox } from "@/components/notifications/inbox";
import { ServiceWorkerRegister } from "@/components/shell/sw-register";
import { Arrival } from "./arrival";
import { AvatarMenu } from "./avatar-menu";
import { Logo } from "@/components/logo";
import { DrivingApp, ThemeSwitch } from "@/components/shell/driving-app";
import { HeaderTitle } from "./header-title";
import { InstallApp } from "@/components/shell/install-app";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#151515",
};

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("student");
  const { sub } = session;
  const parent = isGuardian(session);
  const [course, { name }, guardian] = await Promise.all([
    getActiveCourse(sub), getStudentProfile(sub), parent ? getGuardianName(sub) : null,
  ]);
  const refresher = course?.lessonCount === null;
  return (
    <DrivingApp>
      <ServiceWorkerRegister />
      <header className="flex items-center justify-between">
        <Logo />
        <div className="flex items-center gap-2">
          <InstallApp />
          <NotificationInbox className="size-10" />
          <ThemeSwitch />
          <AvatarMenu initials={initials(guardian ?? name)} name={guardian ? `Parent view · ${guardian}` : name}
            detail={guardian ? `Viewing ${name}` : undefined} parent={parent}>
            <Link href="/student/profile"><UserRound size={17}/>My profile</Link>
            <Link href="/student/billing"><ReceiptText size={17}/>Invoices &amp; payments</Link>
            {course && <DriverCard label="Driving stats"/>}
            <SignOut/>
          </AvatarMenu>
        </div>
      </header>
      <DrivingNav role="student" refresher={refresher}/>
      <main data-student-app="">
        <HeaderTitle />
        {parent && <p className="mb-3 flex h-7 w-fit items-center rounded-full bg-accent-tint px-3 text-xs font-medium text-primary">
          Parent view · {name}’s course
        </p>}
        {!parent && <Arrival />}
        {children}
      </main>
    </DrivingApp>
  );
}
