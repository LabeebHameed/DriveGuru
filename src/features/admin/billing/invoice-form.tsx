"use client";

import { useState } from "react";
import { IconPlus as PlusIcon, IconTrash as Trash2Icon } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/features/admin/ui";
import { formatInr } from "@/lib/format";
import { createInvoiceAction } from "./actions";
import { CATEGORIES, CATEGORY_LABEL, type Category } from "./labels";

type Line = { category: Category; description: string; quantity: number; unitPriceInr: number };
const blank = (): Line => ({ category: "extra_lesson", description: "", quantity: 1, unitPriceInr: 0 });

/** Ad-hoc invoice: add lines for `studentId`, or pick a learner from `students`. GST (18%) is applied by the server to everything except govt fees. */
export function InvoiceForm({ students, studentId }: { students?: { id: string; name: string }[]; studentId?: string }) {
  const [lines, setLines] = useState<Line[]>([blank()]);
  const patch = (i: number, p: Partial<Line>) => setLines((ls) => ls.map((l, idx) => (idx === i ? { ...l, ...p } : l)));
  const net = lines.reduce((s, l) => s + l.quantity * l.unitPriceInr, 0);

  return (
    <form action={createInvoiceAction} className="flex flex-col gap-3 rounded-2xl p-4 ring-1 ring-foreground/10">
      <input type="hidden" name="lines" value={JSON.stringify(lines)} />
      {studentId ? <input type="hidden" name="studentId" value={studentId} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {students ? (
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Learner
            <Select name="studentId" required defaultValue="">
              <option value="" disabled>Choose a learner</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
          </label>
        ) : null}
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Due date (optional)
          <Input type="date" name="dueOn" />
        </label>
      </div>

      <div className="flex flex-col gap-2">
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-12 gap-2">
            <Select className="col-span-12 sm:col-span-3" value={l.category} onChange={(e) => patch(i, { category: e.target.value as Category })} aria-label="Category">
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
              ))}
            </Select>
            <Input className="col-span-12 sm:col-span-4" required maxLength={200} placeholder="Description" value={l.description} onChange={(e) => patch(i, { description: e.target.value })} aria-label="Description" />
            <Input className="col-span-4 sm:col-span-1" type="number" min={1} value={l.quantity} onChange={(e) => patch(i, { quantity: Number(e.target.value) })} aria-label="Quantity" />
            <Input className="col-span-6 sm:col-span-3" type="number" min={1} required placeholder="Price (INR)" value={l.unitPriceInr || ""} onChange={(e) => patch(i, { unitPriceInr: Number(e.target.value) })} aria-label="Unit price" />
            <Button type="button" variant="ghost" size="icon" className="col-span-2 sm:col-span-1" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, idx) => idx !== i))} aria-label="Remove line">
              <Trash2Icon />
            </Button>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, blank()])}>
          <PlusIcon />
          Add line
        </Button>
        <span className="text-xs text-muted-foreground">Before GST: {formatInr(net)}</span>
        <Button type="submit" size="sm">Create invoice</Button>
      </div>
    </form>
  );
}
