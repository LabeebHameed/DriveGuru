"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"

export type MobileTab = { href: string; label: string; icon: React.ReactNode }

/** The bottom tab bar; the active tab follows the current path. */
export function MobileTabs({ tabs, children }: { tabs: MobileTab[]; children?: React.ReactNode }) {
  const pathname = usePathname()
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t bg-card pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-md">
        {tabs.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`)
          return (
            <li key={tab.href} className="flex-1">
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-14 flex-col items-center justify-center gap-0.5 text-xs [&_svg]:size-5",
                  active ? "text-primary" : "text-muted-foreground",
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
