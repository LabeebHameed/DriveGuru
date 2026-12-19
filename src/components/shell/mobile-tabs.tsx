"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"

export type MobileTab = { href: string; label: string; icon?: React.ReactNode }

/** The floating pill tab bar; the active tab is the dark pill and follows the current path. */
export function MobileTabs({ tabs, children }: { tabs: MobileTab[]; children?: React.ReactNode }) {
  const pathname = usePathname()
  return (
    <nav
      aria-label="Main"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(18px+env(safe-area-inset-bottom))] z-10 flex justify-center"
    >
      <ul className="pointer-events-auto flex gap-1 rounded-full bg-card p-[5px] shadow-[0_10px_30px_-10px_rgb(0_0_0/0.25),0_0_0_1px_var(--line)]">
        {tabs.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`)
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-10 items-center gap-1.5 rounded-full px-4 text-xs transition-colors [&_svg]:size-4",
                  active ? "bg-foreground font-medium text-background" : "text-ink-2 hover:bg-muted",
                )}
              >
                {tab.icon}
                {tab.label}
              </Link>
            </li>
          )
        })}
        {children}
      </ul>
    </nav>
  )
}
