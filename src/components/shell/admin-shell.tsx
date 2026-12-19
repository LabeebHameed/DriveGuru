import { LogOutIcon } from "lucide-react"
import { logout } from "@/app/login/actions"
import { Logo } from "@/components/logo"
import { AdminMobileLinks, AdminSidebarLinks } from "@/components/shell/admin-nav"
import { Button } from "@/components/ui/button"

/** Desktop shell: sidebar nav, a top bar with sign-out, content to the right. Used by /admin. */
export function AdminShell({ children, title, actions }: { children: React.ReactNode; title?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex min-h-svh">
      <aside className="sticky top-0 hidden h-svh w-56 shrink-0 flex-col border-r bg-card md:flex">
        <div className="flex h-14 items-center px-5">
          <Logo />
        </div>
        <AdminSidebarLinks />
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
        <AdminMobileLinks />
        <main className="mx-auto max-w-7xl p-6">{children}</main>
      </div>
    </div>
  )
}
