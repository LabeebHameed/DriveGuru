import Link from "next/link"
import {
  BanknoteIcon,
  CalendarDaysIcon,
  CarIcon,
  ChartColumnIcon,
  GraduationCapIcon,
  IdCardIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  PhoneIncomingIcon,
  SettingsIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react"
import { logout } from "@/app/login/actions"
import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"

export const ADMIN_NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboardIcon },
  { href: "/admin/enquiries", label: "Enquiries", icon: PhoneIncomingIcon },
  { href: "/admin/students", label: "Learners", icon: GraduationCapIcon },
  { href: "/admin/schedule", label: "Schedule", icon: CalendarDaysIcon },
  { href: "/admin/instructors", label: "Instructors", icon: UsersIcon },
  { href: "/admin/licence", label: "Licence", icon: IdCardIcon },
  { href: "/admin/fleet", label: "Fleet", icon: CarIcon },
  { href: "/admin/billing", label: "Billing", icon: BanknoteIcon },
  { href: "/admin/payroll", label: "Payroll", icon: WalletIcon },
  { href: "/admin/reports", label: "Reports", icon: ChartColumnIcon },
  { href: "/admin/courses", label: "Courses", icon: SettingsIcon },
] as const

/** Desktop shell: sidebar nav, a top bar with sign-out, content to the right. Used by /admin. */
export function AdminShell({ children, title, actions }: { children: React.ReactNode; title?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex min-h-svh">
      <aside className="sticky top-0 hidden h-svh w-56 shrink-0 flex-col border-r bg-card md:flex">
        <div className="flex h-14 items-center px-5">
          <Logo />
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-2">
          {ADMIN_NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <Icon className="size-4" />
              {label}
            </Link>
          ))}
        </nav>
        <form action={logout} className="p-3">
          <Button type="submit" variant="ghost" size="sm" className="w-full justify-start">
            <LogOutIcon />
            Sign out
          </Button>
        </form>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex h-14 items-center justify-between gap-4 border-b bg-card px-6">
          <h1 className="text-base font-medium">{title ?? "Admin"}</h1>
          <div className="flex items-center gap-2">{actions}</div>
        </header>
        <nav className="flex gap-1 overflow-x-auto border-b px-4 py-2 md:hidden">
          {ADMIN_NAV.map(({ href, label }) => (
            <Link key={href} href={href} className="rounded-lg px-2 py-1 text-xs whitespace-nowrap text-muted-foreground hover:bg-muted">
              {label}
            </Link>
          ))}
        </nav>
        <main className="mx-auto max-w-7xl p-6">{children}</main>
      </div>
    </div>
  )
}
