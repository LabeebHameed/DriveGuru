import { Badge } from "@/components/ui/badge";
import { Empty } from "@/features/admin/ui";
import { Decision } from "@/features/fleet/forms";
import { history } from "@/features/fleet/reports";

/** Instructors' vehicle reports (remarks, expenses, repair and bill approvals) from the instructor app, in the admin kit's look. */
export async function VehicleReports() {
  const rows = await history();
  if (!rows.length) return <Empty>No vehicle reports yet.</Empty>;
  return (
    <ul className="flex flex-col gap-1.5">
      {rows.map((r) => (
        <li key={r.id} className="flex flex-col gap-1.5 rounded-xl px-3 py-2 text-sm ring-1 ring-foreground/10">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium">
              {r.name} · {r.reg}
            </span>
            <span className="flex items-center gap-2">
              <Badge variant="outline">{r.kind}</Badge>
              {r.amount ? <span className="tabular-nums">₹{(r.amount / 100).toFixed(2)}</span> : null}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {r.instructor} · {r.created.toLocaleDateString("en-IN")}
          </p>
          {r.note ? <p className="whitespace-pre-wrap wrap-anywhere">{r.note}</p> : null}
          {r.bill ? (
            <a target="_blank" rel="noopener" className="text-xs underline underline-offset-4" href={`/admin/bill?id=${r.id}`}>
              View bill
            </a>
          ) : null}
          {(["repair", "bill"] as const).map((field) =>
            r[field] ? (
              <div key={field} className="flex items-center justify-between gap-2 border-t pt-1.5">
                <span>
                  <span className="capitalize">{field}</span> · {r[field]}
                </span>
                {r[field] === "Pending" ? <Decision id={r.id} field={field} /> : null}
              </div>
            ) : null,
          )}
        </li>
      ))}
    </ul>
  );
}
