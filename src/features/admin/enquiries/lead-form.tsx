import { PointPicker } from "@/components/map/point-picker";
import { Input } from "@/components/ui/input";
import { Select, Textarea } from "@/features/admin/ui";
import { ActionForm, CheckField, FormField } from "../students/action-form";
import { createLead } from "./actions";
import { LEAD_SOURCES, SOURCE_LABELS, VEHICLE_LABELS } from "./logic";

type Course = { id: string; name: string };

export function LeadForm({ courses }: { courses: Course[] }) {
  return (
    <ActionForm className="rounded-2xl p-5 ring-1 ring-foreground/10" cancelHref="/admin/students?status=enquiries" action={createLead} submitLabel="Add enquiry" resetOnSuccess>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormField label="Name" htmlFor="lead-name">
          <Input id="lead-name" name="name" required />
        </FormField>
        <FormField label="Phone" htmlFor="lead-phone">
          <Input id="lead-phone" name="phone" type="tel" required />
        </FormField>
        <FormField label="Email" htmlFor="lead-email">
          <Input id="lead-email" name="email" type="email" />
        </FormField>
        <FormField label="Source" htmlFor="lead-source">
          <Select id="lead-source" name="source" defaultValue="call">
            {LEAD_SOURCES.map((s) => (
              <option key={s} value={s}>
                {SOURCE_LABELS[s]}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Vehicle" htmlFor="lead-vehicle">
          <Select id="lead-vehicle" name="vehicleType" defaultValue="">
            <option value="">Not sure yet</option>
            {Object.entries(VEHICLE_LABELS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Interested course" htmlFor="lead-course">
          <Select id="lead-course" name="courseId" defaultValue="">
            <option value="">Not decided</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Preferred time" htmlFor="lead-time">
          <Input id="lead-time" name="preferredTime" type="time" />
        </FormField>
        <FormField label="Follow up on" htmlFor="lead-follow">
          <Input id="lead-follow" name="followUpOn" type="date" />
        </FormField>
        <FormField label="Pickup address" htmlFor="lead-address" className="sm:col-span-2">
          <Input id="lead-address" name="pickupAddress" />
        </FormField>
        <FormField label="Pickup point on the map" className="sm:col-span-2 lg:col-span-4">
          <PointPicker />
        </FormField>
        <FormField label="Notes" htmlFor="lead-notes" className="sm:col-span-2">
          <Textarea id="lead-notes" name="notes" className="min-h-9" rows={1} />
        </FormField>
      </div>
      <div className="flex flex-wrap gap-6">
        <CheckField name="hasLearnerLicence" label="Has a learner's licence" />
        <CheckField name="wantsFemaleInstructor" label="Wants a woman instructor" />
      </div>
    </ActionForm>
  );
}
