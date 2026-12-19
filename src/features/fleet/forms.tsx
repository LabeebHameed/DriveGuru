"use client";

import { useActionState, useState } from "react";
import { submitReport, review } from "./report-actions";

export function ReportForm({id,kind}:{id:string;kind:string}) {
  const [error,send,busy] = useActionState(submitReport,"");
  const [issue,setIssue] = useState("");
  const remarks = kind==="Vehicle remarks";
  return <form action={send} className="grid gap-4 rounded-2xl border bg-card p-5 text-sm [&_input]:rounded-lg [&_input]:border [&_input]:p-3 [&_label]:grid [&_label]:gap-2">
    <input type="hidden" name="vehicle" value={id}/><input type="hidden" name="kind" value={kind}/>
    <label>{remarks?"Vehicle condition and remarks":"Notes (optional)"}
      <textarea name="note" rows={4} required={remarks} maxLength={1500} className="rounded-lg border p-3" placeholder={remarks?"Describe what you noticed":"Add a note about this expense"}/></label>
    {kind!=="Fuel expense" && <div className="flex items-center gap-2"><input type="checkbox" id="repair" name="repair" className="size-5 accent-primary"/><label htmlFor="repair">Request repair approval</label></div>}
    <label>Bill amount (₹){remarks?" · If attaching a bill":""}<input type="number" inputMode="decimal" name="amount" required={!remarks} min="0.01" max="9999999.99" step="0.01" placeholder="0.00"/></label>
    <label>Upload bill{remarks?" (optional)":""}<input type="file" name="receipt" required={!remarks} className="w-full min-w-0 file:mr-2 file:font-semibold file:text-primary" accept="image/jpeg,image/png,application/pdf"
      onChange={e=>setIssue((e.target.files?.[0]?.size??0)>5242880?"Choose a bill under 5 MB.":"")}/>
      <span className="text-xs text-muted-foreground">JPG, PNG or PDF up to 5 MB. Admins review submitted bills.</span></label>
    {(issue||error) && <p role="alert" className="text-destructive">{issue||error}</p>}
    <button disabled={busy||!!issue} className="rounded-xl bg-primary p-3 font-semibold text-primary-foreground disabled:opacity-50">{busy?"Submitting…":"Submit for review"}</button>
  </form>;
}

export function Decision({id,field}:{id:string;field:"repair"|"bill"}) {
  const [error,action,busy] = useActionState(review,"");
  return <form action={action} className="mt-2 flex flex-wrap items-center gap-3 text-sm">
    <input type="hidden" name="id" value={id}/><input type="hidden" name="field" value={field}/>
    <button disabled={busy} className="rounded-lg bg-primary px-3 py-2 text-primary-foreground" name="decision" value="approve">{field==="bill"?"Approve bill":"Approve repair & send to workshop"}</button>
    <button disabled={busy} name="decision" value="reject">Reject {field}</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}
