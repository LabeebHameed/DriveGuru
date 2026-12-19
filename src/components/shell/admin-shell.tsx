import "./admin.css"
import { LogOutIcon } from "lucide-react"
import { logout } from "@/app/login/actions"
import { Logo } from "@/components/logo"
import { AdminMobileLinks, AdminSidebarLinks } from "@/components/shell/admin-nav"
import { Button } from "@/components/ui/button"

/** Desktop shell: sidebar nav, a top bar with sign-out, content to the right. Used by /admin. */
export function AdminShell({ children, title, actions }: { children: React.ReactNode; title?: string; actions?: React.ReactNode }) {
  return (
    <div className="admin-workspace flex min-h-svh">
      <aside className="sticky top-0 hidden h-svh w-56 shrink-0 flex-col bg-[#103835] text-white md:flex [--foreground:white] [--primary:#72e6bb] [--muted-foreground:#c2d7d3] [--sidebar-border:#30514f] [--sidebar-accent:#b3f5d9] [--sidebar-accent-foreground:#103835] [--muted:#365956]">
        <div className="flex h-20 items-center px-6">
          <Logo className="[&_svg]:size-7 [&>span]:text-xl [&>span]:font-semibold" />
        </div>
        <AdminSidebarLinks />
        <form action={logout} className="border-t border-sidebar-border p-3 pb-14">
          <Button type="submit" variant="ghost" size="sm" className="w-full justify-start text-muted-foreground hover:text-foreground">
            <LogOutIcon />
            Sign out
          </Button>
        </form>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col bg-background">
        <header className="relative z-30 flex min-h-17 flex-wrap items-center justify-between gap-2 py-3 border-b border-border/80 bg-card/80 px-4 backdrop-blur-xs md:px-8">
          <h1 className="text-lg font-semibold tracking-[-0.015em] text-foreground">{title ?? "Admin"}</h1>
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        </header>
        <AdminMobileLinks>
          <form action={logout}>
            <button type="submit" className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-sm hover:bg-white/10">
              <LogOutIcon size={16} />Sign out
            </button>
          </form>
        </AdminMobileLinks>
        <main className="mx-auto min-w-0 w-full max-w-7xl px-4 py-6 md:px-8">{children}</main>
      </div>
    </div>
  )
}
