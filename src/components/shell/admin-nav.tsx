import {
  IconChartBar as ChartNoAxesCombinedIcon,
  IconCalendarWeek as CalendarDaysIcon,
  IconCar as CarIcon,
  IconRoute as RouteIcon,
  IconSchool as GraduationCapIcon,
  IconLayoutDashboard as LayoutDashboardIcon,
  IconUsersGroup as UsersIcon
} from "@tabler/icons-react"

export const ADMIN_NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboardIcon },
  { href: "/admin/students", label: "Students", icon: GraduationCapIcon },
  { href: "/admin/instructors", label: "Instructors", icon: UsersIcon },
  { href: "/admin/vehicles", label: "Vehicles", icon: CarIcon },
  { href: "/admin/schedule", label: "Schedule", icon: CalendarDaysIcon },
  { href: "/admin/routes", label: "Routes", icon: RouteIcon },
  { href: "/admin/reports", label: "Reports", icon: ChartNoAxesCombinedIcon },
] as const

export const SETTINGS_HREF = "/admin/courses"

export const isActive = (pathname: string, href: string) => (href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`))
