import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { CarFront, Bike, ChevronDown } from "lucide-react";
import { formatInr } from "@/lib/format";
import type { courses } from "@/db/schema";
import { Textarea } from "@/features/admin/ui";
import { ActionForm, CheckField, FormField } from "../students/action-form";
import { updateCourse } from "./actions";

export function CourseForm({ course }: { course: typeof courses.$inferSelect }) {
  const f = (name: string) => `${name}-${course.id}`;
  const Icon = course.vehicleType === "car" ? CarFront : Bike;
  return (
    <details className="group rounded-2xl border bg-card">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl p-4 hover:bg-muted/60 sm:p-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><Icon size={20}/></span>
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-base font-semibold tracking-tight">{course.name}</span>
          <Badge variant="outline">{course.vehicleType === "car" ? "Car" : "Two-wheeler"}</Badge>
          {course.active ? null : <Badge variant="destructive">Inactive</Badge>}
          <span className="w-full text-[13px] text-muted-foreground">
            {course.lessonCount == null ? "Pay per lesson" : `${course.lessonCount} lessons`} · {course.lessonMinutes} min each
          </span>
        </span>
        <span className="text-right font-semibold">{formatInr(course.priceInr)}
          <span className="block text-xs font-normal text-muted-foreground">{course.lessonCount == null ? "per lesson" : "before GST"}</span>
        </span>
        <ChevronDown className="size-5 shrink-0 text-muted-foreground group-open:rotate-180"/>
      </summary>
      <div className="border-t p-5">
        <ActionForm action={updateCourse} submitLabel="Save course">
          <input type="hidden" name="id" value={course.id} />
          <div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormField label="Name" htmlFor={f("name")} className="lg:col-span-2">
              <Input id={f("name")} name="name" defaultValue={course.name} required />
            </FormField>
            <FormField label={course.lessonCount === null ? "Price per lesson (INR)" : "Price (INR, before GST)"} htmlFor={f("price")}>
              <Input id={f("price")} name="priceInr" type="number" min={0} defaultValue={course.priceInr} required />
            </FormField>
            <FormField label="Lessons (blank = pay per lesson)" htmlFor={f("count")}>
              <Input id={f("count")} name="lessonCount" type="number" min={0} defaultValue={course.lessonCount ?? ""} />
            </FormField>
            <FormField label="Lesson minutes" htmlFor={f("minutes")}>
              <Input id={f("minutes")} name="lessonMinutes" type="number" min={10} defaultValue={course.lessonMinutes} required />
            </FormField>
            <FormField label="Extra lesson price (INR)" htmlFor={f("extra")}>
              <Input id={f("extra")} name="extraLessonPriceInr" type="number" min={0} defaultValue={course.extraLessonPriceInr} required />
            </FormField>
            <FormField label="Govt fee (INR)" htmlFor={f("govt")}>
              <Input id={f("govt")} name="govtFeeInr" type="number" min={0} defaultValue={course.govtFeeInr} required />
            </FormField>
            <FormField label="Simulator sessions" htmlFor={f("sim")}>
              <Input id={f("sim")} name="simulatorSessions" type="number" min={0} defaultValue={course.simulatorSessions} required />
            </FormField>
            <FormField label="Description" htmlFor={f("desc")} className="sm:col-span-2 lg:col-span-4">
              <Textarea id={f("desc")} name="description" rows={2} defaultValue={course.description ?? ""} />
            </FormField>
          </div>
          <div className="flex flex-wrap gap-6">
            <CheckField name="includesPickup" label="Includes pickup" defaultChecked={course.includesPickup} />
            <CheckField name="includesTheory" label="Includes theory" defaultChecked={course.includesTheory} />
            <CheckField name="includesLicence" label="Includes licence service" defaultChecked={course.includesLicence} />
            <CheckField name="active" label="Active" defaultChecked={course.active} />
          </div>
        </ActionForm>
      </div>
    </details>
  );
}
