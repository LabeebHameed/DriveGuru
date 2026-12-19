import "./admin.css"
import { LogOut } from "lucide-react"
import { logout } from "@/app/login/actions"
import { AdminSidebar, AdminMobileSidebar } from "./admin-nav"

export function AdminShell({ children, title, actions, subtitle }: {
  children: React.ReactNode
  title?: string
  actions?: React.ReactNode
  subtitle?: React.ReactNode
}) {
  const signOut = (
    <form action={logout}>
      <button type="submit"><LogOut size={18} />Sign out</button>
    </form>
  )
  return (
    <div className="admin-workspace">
      <a className="admin-skip" href="#admin-content">Skip to content</a>
      <aside className="admin-sidebar admin-sidebar-desktop print:hidden">
        <AdminSidebar signOut={signOut} />
      </aside>
      <div className="admin-content-panel min-w-0">
        <AdminMobileSidebar signOut={signOut} />
        <div className="admin-width">
          <header className="admin-page-header">
            <h1>{title ?? "Admin"}</h1>
            {actions && <div className="admin-page-actions flex flex-wrap items-center gap-2">{actions}</div>}
            {subtitle && <div className="admin-subtitle">{subtitle}</div>}
          </header>
          <main id="admin-content" tabIndex={-1}>{children}</main>
        </div>
      </div>
    </div>
  )
}
