"use client";

import { useRef } from "react";
import { Select } from "@/features/admin/ui";
import { LEAD_STATUSES, STATUS_LABELS } from "./logic";

/** Inline status change: picking a value submits the form straight away. */
export function StatusSelect({ leadId, status, action }: { leadId: string; status: string; action: (formData: FormData) => Promise<void> }) {
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form ref={ref} action={action}>
      <input type="hidden" name="leadId" value={leadId} />
      <Select name="status" defaultValue={status} aria-label="Status" className="h-8 w-36" onChange={() => ref.current?.requestSubmit()}>
        {LEAD_STATUSES.map((s) => (
          <option key={s} value={s}>
            {STATUS_LABELS[s]}
          </option>
        ))}
      </Select>
    </form>
  );
}
