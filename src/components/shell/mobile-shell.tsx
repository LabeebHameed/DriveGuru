import {
  IconHome as HouseIcon,
  IconLogout as LogOutIcon
} from "@tabler/icons-react"
import { logout } from "@/app/login/actions"
import { Logo } from "@/components/logo"
import { MobileTabs, type MobileTab } from "./mobile-tabs"
import { ServiceWorkerRegister } from "./sw-register"

/**
 * Mobile-first shell: a slim header, content, and a bottom tab bar. Used by /instructor and
 * /student. Pass more `tabs` as pages are added; Sign out is always the last tab.
 */
export function MobileShell({
  home,
  tabs,
  children,
}: {
  /** The role's home path, e.g. "/student". Used for the default Home tab. */
  home: string
  tabs?: MobileTab[]
  children: React.ReactNode
}) {
  return (
    <div className="min-h-svh pb-20">
      <ServiceWorkerRegister />
      <header className="border-b bg-card">
        <div className="mx-auto flex h-12 max-w-md items-center px-4">
          <Logo />
        </div>
      </header>
      <main className="mx-auto max-w-md p-4">{children}</main>
      <MobileTabs tabs={tabs ?? [{ href: home, label: "Home", icon: <HouseIcon /> }]}>
        <li className="flex-1">
          <form action={logout}>
            <button
              type="submit"
              className="flex h-14 w-full flex-col items-center justify-center gap-0.5 text-xs text-muted-foreground [&_svg]:size-5"
            >
              <LogOutIcon />
              Sign out
            </button>
          </form>
        </li>
      </MobileTabs>
    </div>
  )
}
