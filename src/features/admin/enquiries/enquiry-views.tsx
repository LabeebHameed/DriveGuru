import Link from "next/link";
import { CalendarClock, Columns3, List, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Empty, ROW, RowLink, Table } from "@/features/admin/ui";
import { matchesSearch, pick } from "@/features/admin/list";
import { formatYmd } from "@/lib/format";
import { LEAD_SOURCES, LEAD_STATUSES, SOURCE_LABELS, STATUS_LABELS, VEHICLE_LABELS, followUpBucket } from "./logic";
import { EnquiryPipeline } from "./enquiry-pipeline";
import type { listLeads } from "./queries";

type LeadRow = Awaited<ReturnType<typeof listLeads>>[number];
type ViewMode = "pipeline" | "list";

const enquiryPath = "/admin/students";

function parseEnquiryFilters(params: Record<string, string | string[] | undefined>) {
  const view: ViewMode = pick(params.view) === "list" ? "list" : "pipeline";
  const stage = LEAD_STATUSES.find(status => status === pick(params.stage));
  const source = LEAD_SOURCES.find(source => source === pick(params.source));
  return { view, stage, source, q: pick(params.q)?.trim(), dueOnly: pick(params.due) === "1" };
}

function interest({ lead, courseName }: LeadRow) {
  return courseName ?? (lead.vehicleType ? VEHICLE_LABELS[lead.vehicleType] : null);
}

const recordHref = (id: string) => `${enquiryPath}/enquiries/${id}`;

export function EnquiryViews({ leads, params, today }: {
  leads: LeadRow[];
  params: Record<string, string | string[] | undefined>;
  today: string;
}) {
  const { view, stage, source, q, dueOnly } = parseEnquiryFilters(params);
  const filtered = leads.filter(({ lead, courseName }) =>
    (!stage || lead.status === stage) &&
    (!source || lead.source === source) &&
    (!dueOnly || followUpBucket(lead, today) !== null) &&
    matchesSearch(q, lead.name, lead.phone, lead.email, courseName)
  );
  const hasFilters = Boolean(stage || source || q || dueOnly);
  const href = (mode: ViewMode, options: { clear?: boolean; due?: boolean } = {}) => {
    const query = new URLSearchParams({ status: "enquiries", view: mode });
    if (!options.clear) {
      if (q) query.set("q", q);
      if (stage) query.set("stage", stage);
      if (source) query.set("source", source);
      if (options.due ?? dueOnly) query.set("due", "1");
    }
    return `${enquiryPath}?${query}`;
  };

  return (
    <section aria-label="Enquiries" className="flex min-w-0 flex-col gap-2.5">
      <div className="enquiry-control-bar">
        <form key={href(view)} action={enquiryPath} method="get" className="enquiry-filters">
          <input type="hidden" name="status" value="enquiries"/>
          <input type="hidden" name="view" value={view}/>
          {dueOnly && <input type="hidden" name="due" value="1"/>}
          <div className="enquiry-search">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"/>
            <input aria-label="Search enquiries" name="q" type="search" placeholder="Search enquiries" defaultValue={q}/>
          </div>
          <select name="stage" aria-label="Enquiry status" defaultValue={stage ?? ""}>
            <option value="">All statuses</option>
            {LEAD_STATUSES.map(status => <option value={status} key={status}>{STATUS_LABELS[status]}</option>)}
          </select>
          <select name="source" aria-label="Enquiry source" defaultValue={source ?? ""}>
            <option value="">All sources</option>
            {LEAD_SOURCES.map(source => <option value={source} key={source}>{SOURCE_LABELS[source]}</option>)}
          </select>
          <button type="submit" className={buttonVariants({ variant: "outline", size: "sm" })}>Apply</button>
        </form>
        <nav aria-label="Enquiry view" className="enquiry-view-switch">
          <Link href={href("pipeline")} aria-current={view === "pipeline" ? "page" : undefined}><Columns3 aria-hidden size={16}/> Pipeline</Link>
          <Link href={href("list")} aria-current={view === "list" ? "page" : undefined}><List aria-hidden size={16}/> List</Link>
        </nav>
      </div>
      <div className="flex min-h-7 flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
        <p role="status">{filtered.length} {filtered.length === 1 ? "enquiry" : "enquiries"}</p>
        <Link href={href(view, { due: !dueOnly })} aria-current={dueOnly ? "true" : undefined} className="enquiry-due-filter">
          <CalendarClock aria-hidden size={14}/> Due follow-ups
        </Link>
        {hasFilters && <Link href={href(view, { clear: true })} className="rounded-sm font-medium text-primary hover:underline">Clear filters</Link>}
      </div>
      {view === "pipeline" ? (
        <EnquiryPipeline cards={filtered.map(row => ({
          id: row.lead.id,
          name: row.lead.name,
          interest: interest(row) ?? row.lead.phone,
          source: SOURCE_LABELS[row.lead.source],
          status: row.lead.status,
          linkedStudent: Boolean(row.lead.studentId),
          followUpOn: row.lead.followUpOn,
        }))} stageFilter={stage} dueOnly={dueOnly} today={today}/>
      ) : filtered.length ? (
        <EnquiryList rows={filtered} today={today}/>
      ) : (
        <Empty>{hasFilters ? "No enquiries match these filters." : "No enquiries yet."}</Empty>
      )}
    </section>
  );
}

function EnquiryList({ rows, today }: { rows: LeadRow[]; today: string }) {
  return (
    <Table className="directory" aria-label="Enquiry list">
      <thead>
        <tr><th>Name</th><th>Phone</th><th>Source</th><th>Interest</th><th>Status</th><th>Follow up</th></tr>
      </thead>
      <tbody>
        {rows.map(row => {
          const { lead } = row;
          const due = followUpBucket(lead, today);
          return (
            <tr key={lead.id} className={ROW}>
              <td data-label="Name"><RowLink href={recordHref(lead.id)}>{lead.name}</RowLink></td>
              <td data-label="Phone">{lead.phone}</td>
              <td data-label="Source">{SOURCE_LABELS[lead.source]}</td>
              <td data-label="Interest">{interest(row) ?? "—"}</td>
              <td data-label="Status"><Badge variant="outline"><span aria-hidden className="enquiry-stage-dot" data-stage={lead.status}/>{STATUS_LABELS[lead.status]}</Badge></td>
              <td data-label="Follow up" className={due === "overdue" ? "text-destructive" : undefined}>
                {due === "today" ? "Today" : formatYmd(lead.followUpOn)}
                {due === "overdue" && <span className="ml-1 text-xs">· Overdue</span>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
