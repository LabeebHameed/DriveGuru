"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { CameraIcon, PencilIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { FormState } from "../students/form-state";
import { box, field, initials, Item } from "../students/profile-ui";
import { saveInstructor, uploadInstructorPhoto } from "./actions";

export const SHIFT_LABELS = { morning: "Morning (6am-1pm)", evening: "Evening (1pm-8pm)", both: "Full day" } as const;

export type InstructorValues = {
  id: string;
  name: string;
  phone: string | null;
  email: string;
  gender: string | null;
  dateOfBirth: string | null;
  address: string | null;
  shift: keyof typeof SHIFT_LABELS | null;
  hourlyRateInr: number | null;
  guardianName: string | null;
  guardianPhone: string | null;
  active: boolean;
};

const GENDER: Record<string, string> = { female: "Female", male: "Male", other: "Other" };
const fmtDob = (d: string | null) =>
  d ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${d}T00:00:00`)) : null;

function V({ children }: { children?: React.ReactNode }) {
  return (
    <span className={cn(box, "border-transparent", !children && "text-muted-foreground")} title={typeof children === "string" ? children : undefined}>
      <span className="truncate">{children || "—"}</span>
    </span>
  );
}

/**
 * The instructor's profile card, in the same sequence and style as the student card:
 * photo, name, then DOB · Gender · Phone · Email, Address, then Shift · Rate · Emergency contact.
 * `instructor` set = view with inline Edit; not set = the Add instructor form.
 */
export function InstructorProfile({ instructor, photoUrl, joined }: { instructor?: InstructorValues; photoUrl?: string | null; joined?: string }) {
  const creating = !instructor;
  const [editing, setEditing] = useState(creating);
  const [formKey, setFormKey] = useState(0);
  const [result, save, saving] = useActionState<FormState, FormData>(async (prev, fd) => {
    const r = await saveInstructor(prev, fd);
    if (r.ok && !creating) setEditing(false);
    return r;
  }, {});
  const [name, setName] = useState(instructor?.name ?? "");
  const [preview, setPreview] = useState<string | null>(null);
  const [photoMsg, setPhotoMsg] = useState<FormState>({});
  const [uploading, startUpload] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  if (creating && result.ok && result.instructorId) {
    return (
      <div className="flex flex-col gap-3 rounded-2xl p-5 ring-1 ring-foreground/10">
        <p className="text-sm font-medium">{result.message}</p>
        <div className="flex gap-2">
          <Link href={`/admin/instructors/${result.instructorId}`} className={buttonVariants()}>
            Open instructor
          </Link>
          <Link href="/admin/instructors" className={buttonVariants({ variant: "outline" })}>
            All instructors
          </Link>
        </div>
      </div>
    );
  }

  const onPhoto = (file: File | undefined) => {
    if (!file) return;
    if (creating) return setPreview(URL.createObjectURL(file));
    const fd = new FormData();
    fd.set("instructorId", instructor.id);
    fd.set("file", file);
    startUpload(async () => setPhotoMsg(await uploadInstructorPhoto({}, fd)));
  };
  const cancel = () => {
    setEditing(false);
    setName(instructor?.name ?? "");
    setFormKey((k) => k + 1);
  };
  const shown = preview ?? photoUrl ?? null;
  const v = instructor;

  return (
    <form key={formKey} action={save} className="flex flex-col gap-5 sm:flex-row">
      {v ? <input type="hidden" name="id" value={v.id} /> : null}

      <button
        type="button"
        onClick={() => editing && fileRef.current?.click()}
        disabled={!editing}
        className="group relative size-28 shrink-0 overflow-hidden rounded-2xl ring-1 ring-foreground/10"
        aria-label="Change photo"
        title="Change photo"
      >
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt={name} className="size-full object-cover" />
        ) : (
          <span className="flex size-full items-center justify-center bg-secondary text-3xl font-semibold text-primary">{name.trim() ? initials(name) : "?"}</span>
        )}
        <span
          className={cn(
            "absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/45 text-xs text-white opacity-0 transition-opacity",
            editing && "group-hover:opacity-100",
            uploading && "opacity-100"
          )}
        >
          <CameraIcon className="size-5" />
          {uploading ? "Uploading…" : shown ? "Change photo" : "Add photo"}
        </span>
      </button>
      <input ref={fileRef} type="file" name={creating ? "photo" : undefined} accept="image/*" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          {creating ? (
            <Item label="Name" className="max-w-md flex-1">
              <input name="name" required value={name} onChange={(e) => setName(e.target.value)} className={field} />
            </Item>
          ) : (
            <div className="max-w-md min-w-0 flex-1">
              {editing ? (
                <input name="name" aria-label="Name" required value={name} onChange={(e) => setName(e.target.value)} className={cn(field, "h-10 text-2xl font-semibold")} />
              ) : (
                <h2 className={cn(box, "h-10 border-transparent text-2xl font-semibold")}>{v!.name}</h2>
              )}
            </div>
          )}
          <div className={cn("flex flex-wrap items-center gap-2", creating && "pt-4")}>
            {result.error ? <span className="max-w-xs text-xs text-destructive">{result.error}</span> : null}
            {photoMsg.error ? <span className="text-xs text-destructive">{photoMsg.error}</span> : null}
            {!editing && result.ok ? <span className="text-xs text-emerald-700 dark:text-emerald-400">Saved</span> : null}
            {creating ? (
              <>
                <Link href="/admin/instructors" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                  Cancel
                </Link>
                <Button type="submit" size="sm" disabled={saving}>
                  {saving ? "Adding…" : "Add instructor"}
                </Button>
              </>
            ) : editing ? (
              <>
                <Button type="button" variant="ghost" size="sm" onClick={cancel} disabled={saving}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={saving}>
                  {saving ? "Saving…" : "Save"}
                </Button>
              </>
            ) : (
              <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
                <PencilIcon />
                Edit
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,0.7fr)_minmax(0,1fr)_minmax(0,2fr)]">
            <Item label="Date of birth">
              {editing ? <input name="dateOfBirth" type="date" defaultValue={v?.dateOfBirth ?? ""} className={field} /> : <V>{fmtDob(v!.dateOfBirth)}</V>}
            </Item>
            <Item label="Gender">
              {editing ? (
                <select name="gender" defaultValue={v?.gender ?? ""} className={field}>
                  <option value="">Not set</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                </select>
              ) : (
                <V>{v!.gender ? GENDER[v!.gender] : null}</V>
              )}
            </Item>
            <Item label="Phone">{editing ? <input name="phone" type="tel" defaultValue={v?.phone ?? ""} className={field} /> : <V>{v!.phone}</V>}</Item>
            <Item label={creating ? "Email (login)" : "Email"}>
              {editing ? <input name="email" type="email" required defaultValue={v?.email ?? ""} className={field} /> : <V>{v!.email}</V>}
            </Item>
          </div>

          <Item label="Address">{editing ? <input name="address" defaultValue={v?.address ?? ""} className={field} /> : <V>{v!.address}</V>}</Item>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Item label="Shift">
              {editing ? (
                <select name="shift" defaultValue={v?.shift ?? "both"} className={field}>
                  {Object.entries(SHIFT_LABELS).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              ) : (
                <V>{v!.shift ? SHIFT_LABELS[v!.shift] : null}</V>
              )}
            </Item>
            <Item label="Hourly rate (₹)">
              {editing ? (
                <input name="hourlyRateInr" type="number" min={0} defaultValue={v?.hourlyRateInr ?? ""} className={field} />
              ) : (
                <V>{v!.hourlyRateInr != null ? `₹${v!.hourlyRateInr} / hr` : null}</V>
              )}
            </Item>
            <Item label="Emergency contact">
              {editing ? <input name="guardianName" defaultValue={v?.guardianName ?? ""} className={field} /> : <V>{v!.guardianName}</V>}
            </Item>
            <Item label="Emergency phone">
              {editing ? <input name="guardianPhone" type="tel" defaultValue={v?.guardianPhone ?? ""} className={field} /> : <V>{v!.guardianPhone}</V>}
            </Item>
          </div>

          <div className="flex min-h-6 flex-wrap items-center gap-x-6 gap-y-1 px-2 text-xs text-muted-foreground">
            {joined ? <span>Joined {joined}</span> : <span>Signs in with their email and the default password.</span>}
            {editing ? (
              <label className="flex items-center gap-1.5 text-foreground">
                <input type="checkbox" name="active" defaultChecked={v?.active ?? true} className="size-3.5 accent-primary" />
                Active instructor
              </label>
            ) : (
              <span>{v!.active ? "Active instructor" : "Inactive"}</span>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
