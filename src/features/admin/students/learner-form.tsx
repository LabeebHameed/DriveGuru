"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { IconCamera as CameraIcon, IconCircleCheck as CheckCircle2Icon, IconFileUpload as FileUpIcon } from "@tabler/icons-react";
import { PointPicker } from "@/components/map/point-picker";
import { computeInvoice } from "@/server/billing/gst";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatInr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { createLearner } from "./actions";
import { useAdminForm } from "./action-form";
import { enrolmentInvoiceLines, halfOf, isPerLesson } from "./logic";
import { CardRow, field, initials, Item } from "./profile-ui";

type Course = { id: string; name: string; vehicleType: string; priceInr: number; govtFeeInr: number; lessonCount: number | null };
type Option = { id: string; name: string };

export type LearnerPrefill = {
  leadId?: string;
  name?: string;
  phone?: string;
  email?: string;
  courseId?: string | null;
  pickupAddress?: string | null;
  pickupLat?: number | null;
  pickupLng?: number | null;
  outsideAreaOverride?: boolean;
  preferredTime?: string | null;
  wantsFemaleInstructor?: boolean;
  hasLearnerLicence?: boolean;
};

const DOCS = [
  { type: "id_proof", label: "ID proof" },
  { type: "address_proof", label: "Address proof" },
] as const;

/** An upload tile that holds its own file input: dashed until a file is picked, then shows the file name. */
function DocTile({ name, label, hint, picked, onPick, inputRef }: { name?: string; label: string; hint: string; picked: string | null; onPick?: (f: File | undefined) => void; inputRef?: React.Ref<HTMLInputElement> }) {
  const [own, setOwn] = useState<string | null>(null);
  const file = picked ?? own;
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors",
        file ? "border-emerald-500/40 bg-emerald-500/5" : "border-dashed border-input hover:border-ring hover:bg-muted/40"
      )}
    >
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", file ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-muted text-muted-foreground")}>
        {file ? <CheckCircle2Icon className="size-4" /> : <FileUpIcon className="size-4" />}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-medium">{label}</span>
        <span className="truncate text-xs text-muted-foreground">{file ?? hint}</span>
      </span>
      {name ? (
        <input
          ref={inputRef}
          type="file"
          name={name}
          accept="image/*,application/pdf"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            setOwn(f?.name ?? null);
            onPick?.(f);
          }}
        />
      ) : null}
    </label>
  );
}

function SumLine({ label, value, muted, strong }: { label: string; value: number; muted?: boolean; strong?: boolean }) {
  return (
    <div className={cn("flex items-center justify-between gap-4 py-1", muted && "text-muted-foreground", strong && "border-t pt-2 font-semibold")}>
      <span>{label}</span>
      <span className="tabular-nums">{formatInr(value)}</span>
    </div>
  );
}

/**
 * Enrol a learner (directly or from an enquiry). Laid out exactly like the student page in edit
 * mode: profile card first, then Enrolment, Documents, Learner's licence and Payments rows.
 * Creates the user, enrolment, licence case, documents, invoice and first payment in one go.
 */
export function LearnerForm({
  courses,
  instructors,
  vehicles,
  prefill = {},
  cancelHref = "/admin/students",
}: {
  courses: Course[];
  instructors: (Option & { gender: string | null })[];
  vehicles: (Option & { type: string; regNumber: string })[];
  prefill?: LearnerPrefill;
  cancelHref?: string;
}) {
  const { state: result, submit, pending: saving } = useAdminForm(createLearner);
  const [name, setName] = useState(prefill.name ?? "");
  const [courseId, setCourseId] = useState(prefill.courseId ?? courses[0]?.id ?? "");
  const [lessons, setLessons] = useState("5");
  const [paid, setPaid] = useState<string | null>(null);
  const [hasLL, setHasLL] = useState(prefill.hasLearnerLicence ?? false);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const photoRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => void (photoUrl && URL.revokeObjectURL(photoUrl)), [photoUrl]);

  const course = courses.find((c) => c.id === courseId);
  const perLesson = course ? isPerLesson(course) : false;
  const bill = course ? computeInvoice(enrolmentInvoiceLines(course, Math.max(1, Number(lessons) || 1))) : null;
  const total = bill?.totalInr ?? 0;
  const initial = paid ?? String(halfOf(total));
  const paying = Math.min(total, Math.max(0, Number(initial) || 0));
  const [method, setMethod] = useState<"cash" | "card" | "upi">("cash");
  const [photoName, setPhotoName] = useState<string | null>(null);
  const vehicleOptions = vehicles.filter((v) => !course || v.type === course.vehicleType);

  if (result.ok && result.studentId) {
    return (
      <div className="flex flex-col gap-3 rounded-2xl p-5 ring-1 ring-foreground/10">
        <p className="text-sm font-medium">{result.message}</p>
        <p className="text-sm">
          Login password (shown once): <code className="rounded bg-muted px-1.5 py-0.5 font-mono">{result.password}</code>
        </p>
        <div className="flex gap-2">
          <Link href={`/admin/students/${result.studentId}`} className={buttonVariants()}>
            Open student
          </Link>
          <Link href="/admin/students" className={buttonVariants({ variant: "outline" })}>
            All students
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl p-5 ring-1 ring-foreground/10">
      {prefill.leadId ? <input type="hidden" name="leadId" value={prefill.leadId} /> : null}

      {/* Profile: same sequence as the student page */}
      <div className="flex flex-col gap-5 sm:flex-row">
        <button
          type="button"
          onClick={() => photoRef.current?.click()}
          className="group relative size-28 shrink-0 overflow-hidden rounded-2xl ring-1 ring-foreground/10"
          aria-label="Add photo"
          title="Add photo"
        >
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photoUrl} alt="" className="size-full object-cover" />
          ) : (
            <span className="flex size-full items-center justify-center bg-muted text-3xl font-semibold text-muted-foreground">{name.trim() ? initials(name) : "?"}</span>
          )}
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/45 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100">
            <CameraIcon className="size-5" />
            {photoUrl ? "Change photo" : "Add photo"}
          </span>
        </button>
        <input
          ref={photoRef}
          type="file"
          name="photo"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            setPhotoUrl(f ? URL.createObjectURL(f) : null);
            setPhotoName(f?.name ?? null);
          }}
        />

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="admin-profile-heading flex items-start justify-between gap-3">
            <Item label="Name" className="max-w-md flex-1">
              <input name="name" required value={name} onChange={(e) => setName(e.target.value)} className={field} />
            </Item>
            <div className="flex shrink-0 items-center gap-2 pt-4">
              {result.error ? <span role="alert" className="max-w-xs text-xs text-destructive">{result.error}</span> : null}
              <Link href={cancelHref} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Cancel
              </Link>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? "Enrolling…" : "Enrol student"}
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-x-6 gap-y-3 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,0.7fr)_minmax(0,1fr)_minmax(0,2fr)]">
              <Item label="Date of birth">
                <input name="dateOfBirth" type="date" className={field} />
              </Item>
              <Item label="Gender">
                <select name="gender" defaultValue="" className={field}>
                  <option value="">Not set</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                </select>
              </Item>
              <Item label="Phone">
                <input name="phone" type="tel" required defaultValue={prefill.phone} className={field} />
              </Item>
              <Item label="Email (login)">
                <input name="email" type="email" required defaultValue={prefill.email} className={field} />
              </Item>
            </div>
            <Item label="Address">
              <input name="address" defaultValue={prefill.pickupAddress ?? ""} className={field} />
            </Item>
            <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-3">
              <Item label="Guardian name">
                <input name="guardianName" className={field} />
              </Item>
              <Item label="Guardian phone">
                <input name="guardianPhone" type="tel" className={field} />
              </Item>
              <Item label="Guardian email">
                <input name="guardianEmail" type="email" className={field} />
              </Item>
            </div>
          </div>
        </div>
      </div>

      {/* Rows: same order as the student page */}
      <div className="flex flex-col divide-y border-t text-sm">
        <CardRow label="Enrolment">
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 lg:grid-cols-4">
            <Item label="Course">
              <select name="courseId" value={courseId} onChange={(e) => setCourseId(e.target.value)} required className={field}>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Item>
            {perLesson ? (
              <Item label="Number of lessons">
                <input name="lessons" type="number" min={1} required value={lessons} onChange={(e) => setLessons(e.target.value)} className={field} />
              </Item>
            ) : null}
            <Item label="Instructor">
              <select name="instructorId" defaultValue="" className={field}>
                <option value="">Assign later</option>
                {instructors.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                    {i.gender === "female" ? " (woman)" : ""}
                  </option>
                ))}
              </select>
            </Item>
            <Item label="Vehicle">
              <select name="vehicleId" defaultValue="" className={field}>
                <option value="">Assign later</option>
                {vehicleOptions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </Item>
            <Item label="Preferred time">
              <input name="preferredTime" type="time" defaultValue={prefill.preferredTime ?? ""} className={field} />
            </Item>
            <Item label="Pickup address" className="col-span-2 lg:col-span-3">
              <input name="pickupAddress" defaultValue={prefill.pickupAddress ?? ""} placeholder="Leave empty if no home pick-up" className={field} />
            </Item>
            {/* A div, not <Item>: a <label> around the map would forward map clicks to the first control inside. */}
            <div className="col-span-2 flex min-w-0 flex-col lg:col-span-4">
              <span className="px-[9px] text-xs text-muted-foreground">Pickup point on the map</span>
              <PointPicker
                initial={prefill.pickupLat != null && prefill.pickupLng != null ? { lat: prefill.pickupLat, lng: prefill.pickupLng } : null}
                initialOverride={prefill.outsideAreaOverride}
              />
            </div>
            <label className="flex items-end gap-2 pb-1.5 text-sm">
              <input type="checkbox" name="wantsFemaleInstructor" defaultChecked={prefill.wantsFemaleInstructor} className="size-4 accent-primary" />
              Wants a woman instructor
            </label>
          </div>
        </CardRow>

        <CardRow label="Documents">
          <div className="grid gap-3 sm:grid-cols-3">
            <div role="button" tabIndex={0} onClick={() => photoRef.current?.click()} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && photoRef.current?.click()}>
              <DocTile label="Photo" hint="Click to upload · image" picked={photoName} />
            </div>
            {DOCS.map((d) => (
              <DocTile key={d.type} name={`doc_${d.type}`} label={d.label} hint="Click to upload · image or PDF" picked={null} />
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Up to 2 MB each. Anything missing can be uploaded later from the student page.</p>
        </CardRow>

        <CardRow
          label="Learner's licence"
          actions={
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="hasLearnerLicence" checked={hasLL} onChange={(e) => setHasLL(e.target.checked)} className="size-4 accent-primary" />
              Already has a learner&apos;s licence
            </label>
          }
        >
          <fieldset disabled={!hasLL} className={cn("grid grid-cols-2 gap-x-6 gap-y-3 lg:grid-cols-4", !hasLL && "opacity-50")}>
            <Item label="LL number">
              <input name="llNumber" className={cn(field, "disabled:cursor-not-allowed")} />
            </Item>
            <Item label="LL issue date">
              <input name="llIssuedOn" type="date" className={cn(field, "disabled:cursor-not-allowed")} />
            </Item>
          </fieldset>
        </CardRow>

        <CardRow label="Payments">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl bg-muted/40 p-4 text-sm">
              <div className="mb-2 text-xs font-medium text-muted-foreground">Fee breakdown</div>
              {bill ? (
                <>
                  {bill.items
                    .filter((i) => i.gstApplicable)
                    .map((i) => (
                      <SumLine key={i.description} label={i.quantity > 1 ? `${i.description}` : i.description} value={i.amountInr} />
                    ))}
                  <SumLine label={`CGST ${bill.gstRatePct / 2}%`} value={Math.floor(bill.gstInr / 2)} muted />
                  <SumLine label={`SGST ${bill.gstRatePct / 2}%`} value={bill.gstInr - Math.floor(bill.gstInr / 2)} muted />
                  {bill.govtFeeInr > 0 ? <SumLine label="Government (RTO) fees · no GST" value={bill.govtFeeInr} muted /> : null}
                  <SumLine label="Total" value={total} strong />
                </>
              ) : (
                <span className="text-muted-foreground">Choose a course.</span>
              )}
            </div>

            <div className="flex flex-col gap-3 rounded-xl border p-4 text-sm">
              <div className="text-xs font-medium text-muted-foreground">Collect now</div>
              <label className="flex items-center justify-between gap-3">
                <span>Amount (₹)</span>
                <input
                  name="initialAmount"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={total}
                  step={1}
                  value={initial}
                  onChange={(e) => setPaid(e.target.value)}
                  className="h-8 w-36 border-b border-transparent bg-transparent text-right text-base font-semibold tabular-nums outline-none [appearance:textfield] hover:border-input focus:border-ring [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
              </label>
              <div className="flex items-center justify-between gap-3">
                <span>Payment method</span>
                <input type="hidden" name="method" value={method} />
                <div className="inline-flex w-fit rounded-lg border p-0.5">
                  {(["cash", "card", "upi"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMethod(m)}
                      disabled={paying === 0}
                      className={cn("h-7 rounded-md px-3 text-xs disabled:opacity-50", method === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}
                    >
                      {m === "upi" ? "UPI" : m[0]!.toUpperCase() + m.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-auto flex items-center justify-between border-t pt-3">
                <span className="text-muted-foreground">Balance after this payment</span>
                <span className={cn("font-semibold tabular-nums", total - paying > 0 ? "text-destructive" : "text-emerald-700 dark:text-emerald-400")}>
                  {total - paying > 0 ? formatInr(total - paying) : "Fully paid"}
                </span>
              </div>
            </div>
          </div>
        </CardRow>
      </div>
    </form>
  );
}
