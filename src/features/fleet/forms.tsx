"use client";

import { useActionState, useRef, useState } from "react";
import { readBill } from "./read-bill";
import { billPages } from "./bill-pages";
import { submitReport, review } from "./report-actions";

export function ReportForm({id,kind}:{id:string;kind:string}) {
  const [error,send,busy] = useActionState(submitReport,"");
  const [issue,setIssue] = useState("");
  const remarks = kind==="Vehicle remarks";
  const [amount, setAmount] = useState("");
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState("");
  const request = useRef(0);

  async function scan(file?: File) {
    const current = ++request.current;
    if (!remarks) setAmount("");
    setMessage("");
    setScanning(false);
    setIssue(file && file.size > 5242880 ? "Choose a bill under 5 MB." : "");
    if (!file || file.size > 5242880 || remarks) return;
    setScanning(true);
    try {
      const pages = await billPages(file);
      if (current !== request.current) return;
      const result = await readBill(pages);
      if (current !== request.current) return;
      if (result.amount) {
        setAmount(result.amount);
        setMessage("Check the detected total against your bill before submitting.");
      } else setMessage(result.error + " Enter the total manually.");
    } catch {
      if (current === request.current) setMessage("Unable to scan. Use a clear photo or a PDF of up to four pages, or enter the total manually.");
    } finally {
      if (current === request.current) setScanning(false);
    }
  }

  return <form action={send} className="grid min-w-0 grid-cols-1 gap-4 rounded-[24px] border bg-card p-5 text-sm [&_input:not([type=checkbox])]:rounded-2xl [&_input:not([type=checkbox])]:border [&_input:not([type=checkbox])]:bg-background [&_input:not([type=checkbox])]:p-3 [&_label]:min-w-0 [&_label]:grid [&_label]:gap-2">
    <input type="hidden" name="vehicle" value={id}/><input type="hidden" name="kind" value={kind}/>
    <label>{remarks?"Vehicle condition and remarks":"Notes (optional)"}
      <textarea name="note" rows={4} required={remarks} maxLength={1500} className="rounded-2xl border bg-background p-3" placeholder={remarks?"Describe what you noticed":"Add a note about this expense"}/></label>
    {kind!=="Fuel expense" && <div className="flex items-center gap-2"><input type="checkbox" id="repair" name="repair" className="size-5 accent-primary"/><label className="min-h-11 items-center" htmlFor="repair">Request repair approval</label></div>}
    <label>Upload bill{remarks?" (optional)":""}<input type="file" name="receipt" required={!remarks} className="w-full min-w-0 file:mr-2 file:rounded-full file:border-0 file:bg-accent-tint file:px-3 file:py-1 file:font-medium file:text-primary" accept="image/jpeg,image/png,application/pdf"
      disabled={busy} onChange={e=>void scan(e.target.files?.[0])}/>
      {!remarks && <span className="text-xs text-muted-foreground">Selecting a bill sends its images to Cloudflare Workers AI (Clairic) to read the total.</span>}
      <span className="text-xs text-muted-foreground">JPG, PNG or PDF up to 5 MB. Admins review submitted bills.</span></label>
    {!remarks && <p role="status" className="text-sm text-muted-foreground empty:hidden">{scanning ? "Reading bill with Clairic…" : message}</p>}
    <label>Bill amount (₹){remarks?" · If attaching a bill":""}<input type="number" inputMode="decimal" name="amount" value={amount} disabled={scanning} onChange={e=>setAmount(e.target.value)} required={!remarks} min="0.01" max="9999999.99" step="0.01" placeholder="0.00"/></label>
    {(issue||error) && <p role="alert" className="text-bad">{issue||error}</p>}
    <button disabled={busy||scanning||!!issue} className="h-12 rounded-full bg-primary font-medium text-primary-foreground disabled:opacity-50">{busy?"Submitting…":"Submit for review"}</button>
  </form>;
}

export function Decision({id,field}:{id:string;field:"repair"|"bill"}) {
  const [error,action,busy] = useActionState(review,"");
  return <form action={action} className="mt-2 flex flex-wrap items-center gap-3 text-sm">
    <input type="hidden" name="id" value={id}/><input type="hidden" name="field" value={field}/>
    <button disabled={busy} className="rounded-full bg-primary px-4 py-2 text-primary-foreground" name="decision" value="approve">{field==="bill"?"Approve bill":"Approve repair & send to workshop"}</button>
    <button disabled={busy} name="decision" value="reject">Reject {field}</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}
