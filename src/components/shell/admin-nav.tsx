"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronDown, Menu, BarChart3Icon, CalendarDaysIcon, CarIcon, GraduationCapIcon, LayoutDashboardIcon, SettingsIcon, UsersIcon } from "lucide-react"
import { cn } from "@/lib/utils"

const ADMIN_NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboardIcon },
  { href: "/admin/students", label: "Students", icon: GraduationCapIcon },
  { href: "/admin/instructors", label: "Instructors", icon: UsersIcon },
  { href: "/admin/vehicles", label: "Vehicles", icon: CarIcon },
  { href: "/admin/schedule", label: "Schedule", icon: CalendarDaysIcon },
  { href: "/admin/reports", label: "Reports", icon: BarChart3Icon },
] as const

const SETTINGS_HREF = "/admin/courses"

/** The dashboard only matches exactly; every other tab also owns its sub-routes. */
const isActive = (pathname: string, href: string) => (href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`))

/** Sidebar tabs with the current one highlighted, plus the small "Courses & settings" link. */
export function AdminSidebarLinks() {
  const pathname = usePathname()
  return (
    <>
      <nav className="flex flex-1 flex-col gap-1.5 overflow-y-auto px-3 py-2">
        {ADMIN_NAV.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href)
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-[10px] px-3 py-3 text-sm transition-colors",
                active
                  ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              <Icon className="size-[18px]" />
              {label}
            </Link>
          )
        })}
      </nav>
      <div className="px-3 pb-4">
        <Link
          href={SETTINGS_HREF}
          aria-current={isActive(pathname, SETTINGS_HREF) ? "page" : undefined}
          className={cn(
            "flex items-center gap-3 rounded-lg px-3 py-3 text-sm transition-colors",
            isActive(pathname, SETTINGS_HREF) ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
          )}
        >
          <SettingsIcon className="size-[18px]" />
          Courses &amp; settings
        </Link>
      </div>
    </>
  )
}

/** Keep the active area visible even when the whole navigation cannot fit. */
export function AdminMobileLinks({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const current = ADMIN_NAV.find(item => isActive(pathname, item.href))?.label ?? "Courses & settings"
  return (
    <nav aria-label="Admin" className="bg-[#103835] text-white md:hidden">
      <details key={pathname} className="group">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 text-sm font-medium">
          <Menu size={18} /> {current}
          <ChevronDown className="ml-auto size-4 group-open:rotate-180" />
        </summary>
        <div className="grid grid-cols-2 gap-1 p-2 pt-0">
          {[...ADMIN_NAV, { href: SETTINGS_HREF, label: "Courses & settings", icon: SettingsIcon }].map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href}
              onClick={e => e.currentTarget.closest("details")?.removeAttribute("open")}
              aria-current={isActive(pathname, href) ? "page" : undefined}
              className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm hover:bg-white/10 aria-[current=page]:bg-[#b3f5d9] aria-[current=page]:text-[#103835]">
              <Icon className="size-4 shrink-0" />{label}
            </Link>
          ))}
          {children}
        </div>
      </details>
    </nav>
  )
}
