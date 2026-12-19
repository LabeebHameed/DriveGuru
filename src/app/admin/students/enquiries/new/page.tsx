import { AdminShell } from "@/components/shell/admin-shell";
import { LeadForm } from "@/features/admin/enquiries/lead-form";
import { getFormOptions } from "@/features/admin/students/queries";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "New enquiry" };
export const dynamic = "force-dynamic";

export default async function NewEnquiryPage() {
  await requireRole("admin");
  const options = await getFormOptions();
  return (
    <AdminShell title="New enquiry">
      <LeadForm courses={options.courses} />
    </AdminShell>
  );
}
