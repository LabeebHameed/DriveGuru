import Link from "next/link"
import { AdminShell } from "@/components/shell/admin-shell"
import { buttonVariants } from "@/components/ui/button"

export default function MissingRecord() {
  return (
    <AdminShell title="Record not found">
      <div role="status" className="flex flex-wrap items-center gap-4 rounded-2xl bg-card p-5">
        <span>This record is no longer available.</span>
        <Link href="/admin" className={buttonVariants()}>Dashboard</Link>
      </div>
    </AdminShell>
  )
}
