import { AdminShell } from "@/components/shell/admin-shell";
import { InstructorProfile } from "@/features/admin/instructors/instructor-profile";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "Add instructor" };
export const dynamic = "force-dynamic";

export default async function NewInstructorPage() {
  await requireRole("admin");
  return (
    <AdminShell title="Add instructor">
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-4 rounded-2xl p-5 ring-1 ring-foreground/10">
          <InstructorProfile />

        </section>
      </div>
    </AdminShell>
  );
}
