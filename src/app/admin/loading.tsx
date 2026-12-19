import { AdminShell } from "@/components/shell/admin-shell"
import { Spinner } from "@/components/ui/spinner"

export default function Loading() {
  return (
    <AdminShell title="Loading…">
      <div role="status" className="flex items-center gap-3 rounded-2xl bg-card p-5 text-muted-foreground">
        <Spinner className="text-primary" /> Loading records…
      </div>
    </AdminShell>
  )
}
