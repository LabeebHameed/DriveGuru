"use client";

import { usePathname } from "next/navigation";
import { Logo } from "@/components/logo";

const titles: Record<string, string> = {
  "/student/progress": "My progress",
  "/student/tests": "Tests",
};

/** The logo on Home; the page name on the other tabs. Each page keeps its own (hidden) heading. */
export function HeaderTitle() {
  const title = titles[usePathname()];
  if (!title) return <Logo />;
  return <p className="text-xl font-semibold tracking-tight">{title}</p>;
}
