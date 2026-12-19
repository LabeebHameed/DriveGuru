"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { CalendarDaysIcon, CarIcon, GraduationCapIcon, LayoutDashboardIcon, RouteIcon, SettingsIcon, UsersIcon } from "lucide-react"
import { cn } from "@/lib/utils"

const ADMIN_NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboardIcon },
  { href: "/admin/students", label: "Students", icon: GraduationCapIcon },
  { href: "/admin/instructors", label: "Instructors", icon: UsersIcon },
  { href: "/admin/vehicles", label: "Vehicles", icon: CarIcon },
  { href: "/admin/schedule", label: "Schedule", icon: CalendarDaysIcon },
  { href: "/admin/routes", label: "Routes", icon: RouteIcon },
] as const

const SETTINGS_HREF = "/admin/courses"

/** The dashboard only matches exactly; every other tab also owns its sub-routes. */
const isActive = (pathname: string, href: string) => (href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`))

/** Sidebar tabs with the current one highlighted, plus the small "Courses & settings" link. */
export function AdminSidebarLinks() {
  const pathname = usePathname()
  return (
    <>
      <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-2">
        {ADMIN_NAV.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href)
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors",
                active ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-4" />
              {label}
            </Link>
          )
        })}
      </nav>
      <div className="px-3 pb-1">
        <Link
          href={SETTINGS_HREF}
          aria-current={isActive(pathname, SETTINGS_HREF) ? "page" : undefined}
          className={cn(
            "flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs transition-colors",
            isActive(pathname, SETTINGS_HREF) ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          <SettingsIcon className="size-3.5" />
          Courses &amp; settings
        </Link>
      </div>
    </>
  )
}

/** Horizontal tab strip shown under the top bar on small screens. */
export function AdminMobileLinks() {
  const pathname = usePathname()
  return (
    <nav className="flex gap-1 overflow-x-auto border-b px-4 py-2 md:hidden">
      {[...ADMIN_NAV, { href: SETTINGS_HREF, label: "Courses & settings" }].map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={isActive(pathname, href) ? "page" : undefined}
          className={cn("rounded-lg px-2 py-1 text-xs whitespace-nowrap", isActive(pathname, href) ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted")}
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}
