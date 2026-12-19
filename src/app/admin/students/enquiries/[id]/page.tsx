import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminShell } from "@/components/shell/admin-shell";
import { bookTrial, setLeadStatus } from "@/features/admin/enquiries/actions";
import { SOURCE_LABELS, STATUS_LABELS, VEHICLE_LABELS } from "@/features/admin/enquiries/logic";
import { getLead } from "@/features/admin/enquiries/queries";
import { StatusSelect } from "@/features/admin/enquiries/status-select";
import { ActionForm, FormField } from "@/features/admin/students/action-form";
import { getFormOptions } from "@/features/admin/students/queries";
import { Empty, Section, Select } from "@/features/admin/ui";
import { cn } from "@/lib/utils";
import { formatDate, formatTime, formatYmd } from "@/lib/format";
import { requireRole } from "@/server/auth/session";
import { ymd } from "@/server/scheduling/rules";

export const metadata = { title: "Enquiry" };
export const dynamic = "force-dynamic";

export default async function EnquiryPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("admin");
  const { id } = await params;
  const data = await getLead(id);
  if (!data) notFound();
  const { lead, courseName, trials, open } = data;
  const options = await getFormOptions();
  const vehicles = options.vehicles.filter((v) => v.status === "available" && (!lead.vehicleType || v.type === lead.vehicleType));

  const facts: [string, React.ReactNode][] = [
    ["Phone", lead.phone],
    ["Email", lead.email ?? "—"],
    ["Source", SOURCE_LABELS[lead.source]],
    ["Vehicle", lead.vehicleType ? VEHICLE_LABELS[lead.vehicleType] : "—"],
    ["Interested in", courseName ?? "—"],
    ["Learner's licence", lead.hasLearnerLicence ? "Has one" : "No"],
    ["Pickup", lead.pickupAddress ?? "—"],
    ["Preferred time", lead.preferredTime ?? "—"],
    ["Woman instructor", lead.wantsFemaleInstructor ? "Yes" : "No"],
    ["Follow up", formatYmd(lead.followUpOn)],
  ];

  return (
    <AdminShell
      title={lead.name}
      actions={
        open ? (
          <Link href={`/admin/students/enquiries/${lead.id}/convert`} className={buttonVariants()}>
            Convert to student
          </Link>
        ) : lead.studentId ? (
          <Link href={`/admin/students/${lead.studentId}`} className={buttonVariants({ variant: "outline" })}>
            Open student
          </Link>
        ) : null
      }
    >
      <div className="flex flex-col gap-8">
        <Section title="Enquiry" actions={<StatusSelect leadId={lead.id} status={lead.status} action={setLeadStatus} />}>
          <dl className="grid gap-x-8 gap-y-3 rounded-2xl p-4 ring-1 ring-foreground/10 sm:grid-cols-2 lg:grid-cols-3">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="text-sm">{v}</dd>
              </div>
            ))}
            {lead.notes ? (
              <div className="sm:col-span-2 lg:col-span-3">
                <dt className="text-xs text-muted-foreground">Notes</dt>
                <dd className="text-sm whitespace-pre-wrap">{lead.notes}</dd>
              </div>
            ) : null}
          </dl>
          <p className="text-xs text-muted-foreground">Status: {STATUS_LABELS[lead.status]}</p>
        </Section>

        <Section title="Trial lessons">
          {trials.length ? (
            <ul className="flex flex-col gap-2">
              {trials.map(({ lesson, instructorName, vehicleName }) => (
                <li key={lesson.id} className="flex items-center justify-between rounded-2xl px-4 py-2 text-sm ring-1 ring-foreground/10">
                  <span>
                    <Link className="underline underline-offset-4" href={`/admin/schedule?date=${ymd(lesson.startsAt)}&lesson=${lesson.id}`}>{formatDate(lesson.startsAt)}, {formatTime(lesson.startsAt)}</Link> · {lesson.durationMinutes} min · {instructorName}
                    {vehicleName ? ` · ${vehicleName}` : ""}
                  </span>
                  <Badge variant={lesson.status === "scheduled" ? "secondary" : "outline"}>{lesson.status}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No trial lesson yet.</Empty>
          )}
          {open ? (
            <div className="rounded-2xl p-4 ring-1 ring-foreground/10">
              <h3 className="mb-3 text-sm font-medium">Book a trial lesson</h3>
              <ActionForm action={bookTrial} submitLabel="Book trial" pendingLabel="Checking…">
                <input type="hidden" name="leadId" value={lead.id} />
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <FormField label="Instructor" htmlFor="trial-instructor">
                    <Select id="trial-instructor" name="instructorId" required defaultValue="">
                      <option value="" disabled>
                        Choose…
                      </option>
                      {options.instructors.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name}
                          {i.gender === "female" ? " (woman)" : ""}
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField label="Vehicle" htmlFor="trial-vehicle">
                    <Select id="trial-vehicle" name="vehicleId" defaultValue="">
                      <option value="">Automatic (route&apos;s car)</option>
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.regNumber})
                        </option>
                      ))}
                    </Select>
                  </FormField>
                  <FormField label="Date" htmlFor="trial-date">
                    <Input id="trial-date" name="date" type="date" required min={ymd(new Date())} />
                  </FormField>
                  <FormField label="Time" htmlFor="trial-time">
                    <Input id="trial-time" name="time" type="time" required defaultValue={lead.preferredTime ?? "07:00"} />
                  </FormField>
                </div>
                {lead.wantsFemaleInstructor ? <p className="text-xs text-muted-foreground">They asked for a woman instructor.</p> : null}
              </ActionForm>
            </div>
          ) : null}
        </Section>
        <Link href="/admin/students?status=enquiries" className={cn(buttonVariants({ variant: "link" }), "w-fit px-0")}>
          Back to enquiries
        </Link>
      </div>
    </AdminShell>
  );
}
