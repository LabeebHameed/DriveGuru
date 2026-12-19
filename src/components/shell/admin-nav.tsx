"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useRef } from "react"
import { Menu, BarChart3, CalendarDays, Car, GraduationCap, LayoutDashboard, Settings, Users, X, Bell } from "lucide-react"
import { Logo } from "@/components/logo"

const sections = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/schedule", label: "Schedule", icon: CalendarDays },
  { href: "/admin/students", label: "Students", icon: GraduationCap },
  { href: "/admin/instructors", label: "Instructors", icon: Users },
  { href: "/admin/vehicles", label: "Vehicles", icon: Car },
  { href: "/admin/reports", label: "Reports", icon: BarChart3 },
]

export function AdminSidebar({ signOut, onNavigate }: { signOut: React.ReactNode; onNavigate?: () => void }) {
  const pathname = usePathname()
  const settings = pathname === "/admin/courses"
  return (
    <>
      <Link href="/admin" className="admin-brand-link" onClick={onNavigate}><Logo className="admin-brand" /></Link>
      <nav aria-label="Admin" className="admin-sidebar-nav">
        {sections.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== "/admin" && pathname.startsWith(href + "/"))
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined} onClick={onNavigate}>
              <Icon size={18} />{label}
            </Link>
          )
        })}
      </nav>
      <div className="admin-sidebar-footer admin-sidebar-nav">
        <Link href="/admin#attention" onClick={onNavigate}><Bell size={18} />Alerts</Link>
        <Link href="/admin/courses" aria-current={settings ? "page" : undefined} onClick={onNavigate}><Settings size={18} />Courses</Link>
        {signOut}
      </div>
    </>
  )
}

export function AdminMobileSidebar({ signOut }: { signOut: React.ReactNode }) {
  const drawer = useRef<HTMLDialogElement>(null)
  const close = () => drawer.current?.close()
  return (
    <div className="admin-mobile-bar print:hidden">
      <button type="button" className="nav-icon" aria-label="Open navigation" aria-haspopup="dialog" onClick={() => drawer.current?.showModal()}>
        <Menu size={22} />
      </button>
      <Link href="/admin"><Logo className="admin-brand" /></Link>
      <Link href="/admin#attention" className="nav-icon ml-auto" aria-label="Alerts"><Bell size={19} /></Link>
      <dialog ref={drawer} aria-label="Admin navigation" className="admin-drawer" onClick={event => {
        if (event.target === event.currentTarget) close()
      }}>
        <div className="admin-sidebar relative">
          <button type="button" className="nav-icon absolute top-4 right-2" aria-label="Close navigation" onClick={close}><X size={20} /></button>
          <AdminSidebar signOut={signOut} onNavigate={close} />
        </div>
      </dialog>
    </div>
  )
}
