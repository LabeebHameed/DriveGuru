"use client"

import { AdminShell } from "@/components/shell/admin-shell"
import { Button } from "@/components/ui/button"

export default function AdminError({ retry }: { retry: () => void }) {
  return (
    <AdminShell title="Page unavailable">
      <div role="alert" className="flex flex-wrap items-center gap-4 rounded-2xl bg-card p-5">
        <span>We couldn’t load this page. Please try again.</span>
        <Button onClick={retry}>Try again</Button>
      </div>
    </AdminShell>
  )
}
