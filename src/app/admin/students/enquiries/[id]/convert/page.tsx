import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/components/shell/admin-shell";
import { getLead } from "@/features/admin/enquiries/queries";
import { LearnerForm } from "@/features/admin/students/learner-form";
import { getFormOptions } from "@/features/admin/students/queries";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "Convert enquiry" };
export const dynamic = "force-dynamic";

export default async function ConvertPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin");
  const { id } = await params;
  const data = await getLead(id);
  if (!data) notFound();
  const { lead } = data;
  if (lead.studentId) redirect(`/admin/students/${lead.studentId}`);
  const options = await getFormOptions();

  return (
    <AdminShell title={`Convert ${lead.name} to a student`}>
      <p className="work-note">From the enquiry · {[
        lead.name, lead.phone, lead.email, lead.courseId && "Course", lead.pickupAddress && "Pickup address",
        lead.preferredTime, lead.hasLearnerLicence && "Learner’s licence", lead.wantsFemaleInstructor && "Instructor preference",
      ].filter(Boolean).join(" · ")}</p>
      <LearnerForm
        courses={options.courses}
        instructors={options.instructors}
        vehicles={options.vehicles}
        prefill={{
          leadId: lead.id,
          name: lead.name,
          phone: lead.phone,
          email: lead.email ?? "",
          courseId: lead.courseId,
          pickupAddress: lead.pickupAddress,
          pickupLat: lead.pickupLat,
          pickupLng: lead.pickupLng,
          outsideAreaOverride: lead.outsideAreaOverride,
          preferredTime: lead.preferredTime,
          wantsFemaleInstructor: lead.wantsFemaleInstructor,
          hasLearnerLicence: lead.hasLearnerLicence,
        }}
        cancelHref={`/admin/students/enquiries/${lead.id}`}
      />
    </AdminShell>
  );
}
