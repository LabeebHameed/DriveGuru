import { Input } from "@/components/ui/input";
import { Select } from "@/features/admin/ui";
import { ActionForm, FormField } from "../students/action-form";
import { addLeave } from "./actions";

/** Mark leave / sick days. Pass `instructorId` to fix the instructor, or `instructors` to choose one. */
export function LeaveForm({ instructorId, instructors }: { instructorId?: string; instructors?: { id: string; name: string }[] }) {
  return (
    <ActionForm action={addLeave} submitLabel="Mark leave" resetOnSuccess>
      {instructorId ? <input type="hidden" name="instructorId" value={instructorId} /> : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {instructors ? (
          <FormField label="Instructor" htmlFor="lv-instructor">
            <Select id="lv-instructor" name="instructorId" required defaultValue="">
              <option value="" disabled>
                Choose…
              </option>
              {instructors.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </Select>
          </FormField>
        ) : null}
        <FormField label="From" htmlFor="lv-from">
          <Input id="lv-from" name="fromDate" type="date" required />
        </FormField>
        <FormField label="To (inclusive)" htmlFor="lv-to">
          <Input id="lv-to" name="toDate" type="date" required />
        </FormField>
        <FormField label="Reason" htmlFor="lv-reason">
          <Input id="lv-reason" name="reason" placeholder="Sick, personal…" />
        </FormField>
      </div>
    </ActionForm>
  );
}
