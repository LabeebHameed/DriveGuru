"use client";

import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";

export function ShareTools({ url, label }: { url: string; label: string }) {
  const [message, setMessage] = useState("");
  const subject = "FirstGear owner report · " + label;
  const body = "Here is the read-only report for " + label + ". This link expires seven days after creation.\n\n" + url;
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Copied");
    } catch {
      setMessage("Select the link and copy it manually.");
    }
  }
  const style = buttonVariants({ variant: "outline", size: "sm" });
  return <section className="report-controls rounded-2xl border p-4">
    <h2 className="text-sm font-medium">Owner snapshot · {label} · expires in 7 days</h2>
    <p className="my-2 text-xs text-muted-foreground">Anyone with the link can read the totals. Individual invoices and payroll are private.</p>
    <div className="flex flex-wrap items-center gap-2">
      <input aria-label="Share link" readOnly value={url} onFocus={e => e.target.select()} className="min-w-36 flex-1 rounded-xl border px-3 py-2 text-sm" />
      <Button type="button" size="sm" onClick={copy}>Copy link</Button>
      <a className={style} href={`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}>Draft email</a>
      <a className={style} href={url} target="_blank" rel="noreferrer">Open report ↗</a>
    </div>
    <span role="status" className="text-sm">{message}</span>
  </section>;
}
