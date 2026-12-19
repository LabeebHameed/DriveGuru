import { PlusIcon } from "lucide-react";
import { AdminShell } from "@/components/shell/admin-shell";
import { InstructorProfile } from "@/features/admin/instructors/instructor-profile";
import { Empty } from "@/features/admin/ui";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "Add instructor" };
export const dynamic = "force-dynamic";

/** Same layout as the instructor page: profile card, then Workload, Leave and Pay rows, then Lessons. */
export default async function NewInstructorPage() {
  await requireRole("admin");
  return (
    <AdminShell title="Add instructor">
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-4 rounded-2xl p-5 ring-1 ring-foreground/10">
          <InstructorProfile />

          <div className="flex flex-col divide-y border-t text-sm text-muted-foreground [&>div]:py-2">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium">Workload</span>
              <div className="flex flex-wrap items-center gap-x-6">
                <span>
                  <span className="font-medium text-foreground">0</span> lessons this week
                </span>
                <span>
                  <span className="font-medium text-foreground">0</span> hours this month
                </span>
                <span>
                  <span className="font-medium text-foreground">0</span> upcoming
                </span>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium">Leave</span>
                <span className="flex size-6 items-center justify-center rounded-md opacity-40" title="Add the instructor first">
                  <PlusIcon className="size-3.5" />
                </span>
              </div>
              <span>No upcoming leave</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium">Pay · this month</span>
              <span>Paid by the hour at the rate above, for lessons taught.</span>
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium">
            Lessons <span className="font-normal text-muted-foreground">· 0 upcoming</span>
          </h2>
          <Empty>Lessons show here once they are booked with this instructor.</Empty>
        </section>
      </div>
    </AdminShell>
  );
}
