"use client"

import { Suspense, createContext, useContext, useState } from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import {
  IconArrowLeft as ArrowLeft,
  IconHelpCircle as CircleHelp,
  IconLogout as LogOut,
  IconMenu2 as Menu,
  IconSettings as Settings,
  IconX as X
} from "@tabler/icons-react"
import { logout } from "@/app/login/actions"
import { LogoMark } from "@/components/logo"
import { ThemeContext, ThemeToggle } from "./admin-theme"
import { ADMIN_NAV, isActive, SETTINGS_HREF } from "./admin-nav"
import "@/features/admin/dashboard/dashboard.css"
import "./admin.css"
import "./workspaces.css"

const MenuContext = createContext({ open: false, show: () => {} })

export function MenuButton() {
  const { open, show } = useContext(MenuContext)
  return (
    <button className="fleet-mobile-nav" aria-label="Navigation" aria-expanded={open} aria-controls="mobile-navigation" onClick={show}>
      <Menu />
    </button>
  )
}

function BackLink({ href, label }: { href: string; label: string }) {
  const back = useSearchParams().get("back")
  const schedule = back?.startsWith("/admin/schedule?")
  const target = back && (schedule || back.startsWith(href + "?")) ? back : href
  return <Link href={target}><ArrowLeft size={14} />{schedule ? "Schedule" : label}</Link>
}

export function AdminShell({ children, title, actions, dashboard = false }: {
  children: React.ReactNode
  title?: string
  actions?: React.ReactNode
  dashboard?: boolean
}) {
  const { dark } = useContext(ThemeContext)
  const path = usePathname()
  const active = ADMIN_NAV.find(item => isActive(path, item.href))
  const isHelp = path === "/admin/help"
  const nested = active && active.href !== path
  const [open, setOpen] = useState(false)
  const [preview, setPreview] = useState(false)
  const close = () => setOpen(false)
  const expanded = preview

  function navigation(compact: boolean) {
    return (
      <aside className="fleet-rail" data-open={compact}
        onPointerEnter={event => { if (!compact && event.pointerType === "mouse") setPreview(true) }}
        onPointerLeave={() => { if (!compact) setPreview(false) }}
        onFocus={event => { if (!compact && event.target.matches(":focus-visible")) setPreview(true) }}
        onBlur={event => { if (!compact && !event.currentTarget.contains(event.relatedTarget)) setPreview(false) }}
        onKeyDown={event => {
          if (event.key !== "Escape") return
          if (compact) close()
          else setPreview(false)
        }}>
        <Link onClick={close} href="/admin" className="fleet-logo"><LogoMark />DriveGuru</Link>
        {compact && <button className="close-nav" aria-label="Close navigation" onClick={close}><X size={18} /></button>}
        <nav aria-label="Admin">
          {ADMIN_NAV.map(({ href, label, icon: Icon }) => (
            <Link onClick={close} key={href} href={href} aria-current={isActive(path, href) ? "page" : undefined}><i><Icon /></i>{label}</Link>
          ))}
        </nav>
        <Link href="/admin/help" onClick={close} aria-current={isHelp ? "page" : undefined}><i><CircleHelp /></i>Help</Link>
        <Link onClick={close} href={SETTINGS_HREF} aria-current={path === SETTINGS_HREF ? "page" : undefined}><i><Settings /></i>Courses &amp; settings</Link>
        <ThemeToggle />
        <form action={logout}><button><i><LogOut /></i>Sign out</button></form>
      </aside>
    )
  }

  return (
    <MenuContext.Provider value={{ open, show: () => setOpen(value => !value) }}>
      <div className={`fleet-dashboard${dark ? " dark" : ""}${dashboard ? "" : " admin-page"}`} data-dev={process.env.NODE_ENV === "development"} data-rail-expanded={expanded}>
        {navigation(false)}
        <div id="mobile-navigation" hidden={!open}>
          {open && navigation(true)}
        </div>
        {dashboard ? children : (
          <div className="admin-workspace">
            <header className="admin-header">
              <MenuButton />
              <div>
                {nested && <Suspense><BackLink href={active.href} label={active.label} /></Suspense>}
                <h1>{title}</h1>
              </div>
              {actions && <div className="admin-actions">{actions}</div>}
            </header>
            <main>{children}</main>
          </div>
        )}
      </div>
    </MenuContext.Provider>
  )
}
