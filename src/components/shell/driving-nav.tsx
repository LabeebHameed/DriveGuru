"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type InstructorTab = "Home" | "Vehicle";
type Navigation =
  | { role: "instructor"; active?: InstructorTab; onSelect?: (tab: InstructorTab) => void }
  | { role: "student"; refresher: boolean };

export function DrivingNav(props: Navigation) {
  const path = usePathname();
  const student = props.role === "student";
  const tabs = student ? [
    { name: "Home", href: "/student/home" },
    ...(!props.refresher ? [
      { name: "Progress", href: "/student/progress" },
      { name: "Tests", href: "/student/tests" },
    ] : []),
    { name: "Profile", href: "/student/profile" },
  ] : [
    { name: "Home", href: "/instructor" },
    { name: "Vehicle", href: "/instructor?tab=vehicle" },
    { name: "Profile", href: "/instructor/profile" },
  ];
  return <nav aria-label="Main" className="driving-nav">
    <div>
      {tabs.map(({ name, href }) => {
        const current = !student && props.active ? props.active === name : path === href;
        if (!student && props.onSelect && (name === "Home" || name === "Vehicle")) {
          const select = props.onSelect;
          return <button key={name} aria-current={current ? "page" : undefined}
            onClick={() => current ? window.scrollTo(0, 0) : select(name)}>{name}</button>;
        }
        return <Link key={name} href={href} aria-current={current ? "page" : undefined}>{name}</Link>;
      })}
    </div>
  </nav>;
}
