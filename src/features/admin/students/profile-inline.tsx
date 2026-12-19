"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { CameraIcon, PencilIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { updateProfile, uploadDocument } from "./actions";
import type { FormState } from "./form-state";
import { box, field, initials, Item } from "./profile-ui";

export type ProfileValues = {
  id: string;
  name: string;
  phone: string | null;
  email: string;
  gender: string | null;
  dateOfBirth: string | null;
  address: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  guardianEmail: string | null;
  active: boolean;
};

const GENDER: Record<string, string> = { female: "Female", male: "Male", other: "Other" };
const fmtDob = (d: string | null) =>
  d ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${d}T00:00:00`)) : null;

/** Read-only value; a dash when empty. */
function V({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn(box, "border-transparent", !children && "text-muted-foreground", className)} title={typeof children === "string" ? children : undefined}>
      <span className="truncate">{children || "—"}</span>
    </span>
  );
}

/**
 * The CV-style header of the student page. Read-only until "Edit" is pressed; then every value
 * (and the photo) can be changed in place, with Save / Cancel.
 */
export function ProfileInline({ student, photoUrl, joined }: { student: ProfileValues; photoUrl: string | null; joined: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [result, save, saving] = useActionState<FormState, FormData>(async (prev, fd) => {
    const r = await updateProfile(prev, fd);
    if (r.ok) setEditing(false);
    return r;
  }, {});
  const [photoMsg, setPhotoMsg] = useState<FormState>({});
  const [uploading, startUpload] = useTransition();

  const cancel = () => {
    setEditing(false);
    setFormKey((k) => k + 1); // remount inputs with the saved values
  };

  const onPhoto = (file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.set("studentId", student.id);
    fd.set("type", "photo");
    fd.set("file", file);
    startUpload(async () => setPhotoMsg(await uploadDocument({}, fd)));
  };

  return (
    <form key={formKey} ref={formRef} action={save} className="flex flex-col gap-5 sm:flex-row">
      <input type="hidden" name="studentId" value={student.id} />

      <button
        type="button"
        onClick={() => editing && fileRef.current?.click()}
        disabled={!editing}
        className="group relative size-28 shrink-0 overflow-hidden rounded-2xl ring-1 ring-foreground/10"
        aria-label="Change photo"
        title="Change photo"
      >
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoUrl} alt={student.name} className="size-full object-cover" />
        ) : (
          <span className="flex size-full items-center justify-center bg-secondary text-3xl font-semibold text-primary">{initials(student.name)}</span>
        )}
        <span
          className={cn(
            "absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/45 text-xs text-white opacity-0 transition-opacity",
            editing && "group-hover:opacity-100",
            uploading && "opacity-100"
          )}
        >
          <CameraIcon className="size-5" />
          {uploading ? "Uploading…" : photoUrl ? "Change photo" : "Add photo"}
        </span>
      </button>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-md min-w-0 flex-1">
            {editing ? (
              <input name="name" aria-label="Name" defaultValue={student.name} required className={cn(field, "h-10 text-2xl font-semibold")} />
            ) : (
              <h2 className={cn(box, "h-10 border-transparent text-2xl font-semibold")}>{student.name}</h2>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {result.error ? <span className="text-xs text-destructive">{result.error}</span> : null}
            {photoMsg.error ? <span className="text-xs text-destructive">{photoMsg.error}</span> : null}
            {!editing && result.ok ? <span className="text-xs text-emerald-700 dark:text-emerald-400">Saved</span> : null}
            {editing ? (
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
              {editing ? <input name="dateOfBirth" type="date" defaultValue={student.dateOfBirth ?? ""} className={field} /> : <V>{fmtDob(student.dateOfBirth)}</V>}
            </Item>
            <Item label="Gender">
              {editing ? (
                <select name="gender" defaultValue={student.gender ?? ""} className={field}>
                  <option value="">Not set</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                </select>
              ) : (
                <V>{student.gender ? GENDER[student.gender] : null}</V>
              )}
            </Item>
            <Item label="Phone">{editing ? <input name="phone" defaultValue={student.phone ?? ""} className={field} /> : <V>{student.phone}</V>}</Item>
            <Item label="Email">{editing ? <input name="email" type="email" required defaultValue={student.email} className={field} /> : <V>{student.email}</V>}</Item>
          </div>

          <Item label="Address">{editing ? <input name="address" defaultValue={student.address ?? ""} className={field} /> : <V>{student.address}</V>}</Item>

          <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-3">
            <Item label="Guardian name">{editing ? <input name="guardianName" defaultValue={student.guardianName ?? ""} className={field} /> : <V>{student.guardianName}</V>}</Item>
            <Item label="Guardian phone">{editing ? <input name="guardianPhone" defaultValue={student.guardianPhone ?? ""} className={field} /> : <V>{student.guardianPhone}</V>}</Item>
            <Item label="Guardian email">
              {editing ? <input name="guardianEmail" type="email" defaultValue={student.guardianEmail ?? ""} className={field} /> : <V>{student.guardianEmail}</V>}
            </Item>
          </div>

          <div className="flex min-h-6 flex-wrap items-center gap-x-6 gap-y-1 px-2 text-xs text-muted-foreground">
            <span>Joined {joined}</span>
            {editing ? (
              <label className="flex items-center gap-1.5 text-foreground">
                <input type="checkbox" name="active" defaultChecked={student.active} className="size-3.5 accent-primary" />
                Active learner
              </label>
            ) : (
              <span>{student.active ? "Active learner" : "Inactive"}</span>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
