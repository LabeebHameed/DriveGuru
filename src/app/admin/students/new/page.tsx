import { AdminShell } from "@/components/shell/admin-shell";
import { LearnerForm } from "@/features/admin/students/learner-form";
import { getFormOptions } from "@/features/admin/students/queries";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "Enrol student" };
export const dynamic = "force-dynamic";

export default async function NewStudentPage() {
  await requireRole("admin");
  const options = await getFormOptions();
  return (
    <AdminShell title="Enrol a student">
      <LearnerForm courses={options.courses} instructors={options.instructors} vehicles={options.vehicles} />
    </AdminShell>
  );
}
