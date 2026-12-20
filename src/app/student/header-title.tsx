"use client";

import { usePathname } from "next/navigation";

const titles: Record<string, string> = {
  "/student/billing": "Invoices & payments",
  "/student/profile": "My profile",
  "/student/home": "My course",
  "/student/progress": "My progress",
  "/student/tests": "Tests",
};

export function HeaderTitle() {
  const path = usePathname();
  return <div className="route-heading"><h1>{titles[path]}</h1></div>;
}
