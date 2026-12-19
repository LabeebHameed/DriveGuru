import { LogOutIcon } from "lucide-react"
import { logout } from "@/app/login/actions"
import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"

/** Desktop shell: a top bar with the logo and sign-out, content below. Used by /admin. */
export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-svh">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
          <Logo />
          <form action={logout}>
            <Button type="submit" variant="ghost" size="sm">
              <LogOutIcon />
              Sign out
            </Button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-6xl p-6">{children}</main>
    </div>
  )
}
