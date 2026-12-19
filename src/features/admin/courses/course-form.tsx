import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { courses } from "@/db/schema";
import { Textarea } from "@/features/admin/ui";
import { ActionForm, CheckField, FormField } from "../students/action-form";
import { updateCourse } from "./actions";

export function CourseForm({ course }: { course: typeof courses.$inferSelect }) {
  const f = (name: string) => `${name}-${course.id}`;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {course.name}
          <Badge variant="outline">{course.vehicleType === "car" ? "Car" : "Two-wheeler"}</Badge>
          {course.active ? null : <Badge variant="destructive">Inactive</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ActionForm allowReset action={updateCourse} submitLabel="Save course">
          <input type="hidden" name="id" value={course.id} />
          <fieldset className="course-fields"><legend>Lesson structure</legend>
            <FormField label="Name" htmlFor={f("name")} className="lg:col-span-2">
              <Input id={f("name")} name="name" defaultValue={course.name} required />
            </FormField>
            <FormField label="Lessons (blank = pay per lesson)" htmlFor={f("count")}>
              <Input id={f("count")} name="lessonCount" type="number" min={0} defaultValue={course.lessonCount ?? ""} />
            </FormField>
            <FormField label="Lesson minutes" htmlFor={f("minutes")}>
              <Input id={f("minutes")} name="lessonMinutes" type="number" min={10} defaultValue={course.lessonMinutes} required />
            </FormField>
            <FormField label="Simulator sessions" htmlFor={f("sim")}>
              <Input id={f("sim")} name="simulatorSessions" type="number" min={0} defaultValue={course.simulatorSessions} required />
            </FormField>
            <FormField label="Description" htmlFor={f("desc")} className="sm:col-span-2 ">
              <Textarea id={f("desc")} name="description" rows={2} defaultValue={course.description ?? ""} />
            </FormField>
          </fieldset>
          <fieldset className="course-fields"><legend>Pricing and fees</legend>
            <FormField label={course.lessonCount === null ? "Price per lesson (INR)" : "Price (INR, before GST)"} htmlFor={f("price")}>
              <Input id={f("price")} name="priceInr" type="number" min={0} defaultValue={course.priceInr} required />
            </FormField>
            <FormField label="Extra lesson price (INR)" htmlFor={f("extra")}>
              <Input id={f("extra")} name="extraLessonPriceInr" type="number" min={0} defaultValue={course.extraLessonPriceInr} required />
            </FormField>
            <FormField label="Govt fee (INR)" htmlFor={f("govt")}>
              <Input id={f("govt")} name="govtFeeInr" type="number" min={0} defaultValue={course.govtFeeInr} required />
            </FormField>
          </fieldset>
          <h3>Included services</h3>
          <div className="flex flex-wrap gap-6">
            <CheckField name="includesPickup" label="Includes pickup" defaultChecked={course.includesPickup} />
            <CheckField name="includesTheory" label="Includes theory" defaultChecked={course.includesTheory} />
            <CheckField name="includesLicence" label="Includes licence service" defaultChecked={course.includesLicence} />
            <CheckField name="active" label="Active" defaultChecked={course.active} />
          </div>
        </ActionForm>
      </CardContent>
    </Card>
  );
}
