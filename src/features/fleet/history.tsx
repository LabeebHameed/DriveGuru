import { history } from "./reports";
import { Decision } from "./forms";

export async function History({vehicle}:{vehicle?:string}) {
  const rows = await history(vehicle);
  return <section className="grid gap-3">
    <h2 className="text-sm font-semibold">{vehicle?"Remarks and expenses":"Vehicle reports"}</h2>
    {!rows.length && <p className="text-sm text-muted-foreground">No reports yet.</p>}
    {rows.map(r=><article key={r.id} className="grid gap-2 rounded-[24px] border bg-card p-4 text-sm">
      {!vehicle && <strong>{r.name} · {r.reg}</strong>}
      <div className="flex justify-between font-medium">{r.kind}{r.amount && <span>₹{(r.amount/100).toFixed(2)}</span>}</div>
      <p className="text-xs text-muted-foreground">{r.instructor} · {r.created.toLocaleDateString("en-IN")}</p>
      {r.note && <p className="whitespace-pre-wrap wrap-anywhere">{r.note}</p>}
      {!vehicle && r.bill && <a target="_blank" rel="noopener" className="text-primary underline" href={"/admin/bill?id="+r.id}>View bill</a>}
      {(["repair","bill"] as const).map(field=>r[field] && <div key={field} className="border-t pt-2">
        <span className="capitalize">{field}</span> · {r[field]}
        {!vehicle && r[field]==="Pending" && <Decision id={r.id} field={field}/>}
      </div>)}
    </article>)}
  </section>;
}
