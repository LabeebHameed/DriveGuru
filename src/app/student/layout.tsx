import type { Viewport } from "next";
import { DriverCard } from "@/features/ratings/card";
import "./standalone.css";
import Link from "next/link";
import { UserRound } from "lucide-react";
import { requireRole } from "@/server/auth/session";
import { getActiveCourse } from "@/features/student/queries";
import { getStudentProfile } from "@/features/student/profile";
import { initials } from "@/features/student/initials";
import { SignOut } from "@/components/shell/profile-controls";
import { DrivingNav } from "@/components/shell/driving-nav";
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
  const { sub } = await requireRole("student");
  const [course, { name }] = await Promise.all([getActiveCourse(sub), getStudentProfile(sub)]);
  const refresher = course?.lessonCount === null;
  return (
    <DrivingApp>
      <ServiceWorkerRegister />
      <header className="flex items-center justify-between">
        <Logo />
        <div className="flex items-center gap-2">
          <InstallApp />
          <ThemeSwitch />
          <AvatarMenu initials={initials(name)} name={name}>
            <Link href="/student/profile"><UserRound size={17}/>My profile</Link>
            {course && <DriverCard label="Driving stats"/>}
            <SignOut/>
          </AvatarMenu>
        </div>
      </header>
      <DrivingNav role="student" refresher={refresher}/>
      <main data-student-app="">
        <HeaderTitle />
        <Arrival />
        {children}
      </main>
    </DrivingApp>
  );
}
