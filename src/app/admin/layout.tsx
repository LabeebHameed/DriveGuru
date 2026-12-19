import { cookies } from "next/headers"
import { AdminTheme } from "@/components/shell/admin-theme"

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const dark = (await cookies()).get("admin-theme")?.value !== "light"
  return <AdminTheme initialDark={dark}>{children}</AdminTheme>
}
