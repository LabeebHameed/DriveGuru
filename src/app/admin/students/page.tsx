import { GraduationCap, Wallet, IdCard } from "lucide-react";
import Link from "next/link";
import { AlertCircleIcon, CheckCircle2Icon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { AdminShell } from "@/components/shell/admin-shell";
import { SOURCE_LABELS, STATUS_LABELS, VEHICLE_LABELS, isOpen } from "@/features/admin/enquiries/logic";
import { followUpsDue, listLeads } from "@/features/admin/enquiries/queries";
import { first, Notice } from "@/features/admin/fleet/ui";
import { getLicenceBoard } from "@/features/admin/licence/queries";
import { matchesSearch, pick } from "@/features/admin/list";
import { STAGE_LABELS, STUDENT_VIEW_LABELS, inStudentView, parseStudentView, type StudentView } from "@/features/admin/students/logic";
import { listStudents } from "@/features/admin/students/queries";
import { AddMenu, Summary, Empty, FilterChips, ROW, RowLink, SearchForm, StatCard, Table, Toolbar } from "@/features/admin/ui";
import { formatInr, formatYmd } from "@/lib/format";
import { requireRole } from "@/server/auth/session";
import { ymd } from "@/server/scheduling/rules";

export const metadata = { title: "Students" };
export const dynamic = "force-dynamic";

const CHIP_ORDER: StudentView[] = ["enquiries", "active", "completed", "dues", "all"];

export default async function StudentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("admin");
  const sp = await searchParams;
  const q = pick(sp.q);
  const view = parseStudentView(pick(sp.status));

  const [students, leads, due, board] = await Promise.all([listStudents(), listLeads({}), followUpsDue(ymd(new Date())), getLicenceBoard()]);

  // Overview numbers always describe the whole school, whatever the table below is filtered to.
  const activeCount = students.filter((r) => r.state === "active").length;
  const openLeads = leads.filter((l) => isOpen(l.lead.status)).length;
  const owing = students.filter((r) => r.balanceInr > 0);
  const owedInr = owing.reduce((s, r) => s + r.balanceInr, 0);
  const expiring = board.alerts.expiring.length;
  const testsSoon = board.alerts.testsSoon.length;

  const rows = students
    .filter((r) => inStudentView(view, r) && matchesSearch(q, r.student.name, r.student.phone, r.student.email))
    .sort((a, b) => (view === "dues" ? b.balanceInr - a.balanceInr : 0));
  const leadRows = leads.filter((l) => l.lead.status !== "converted" && matchesSearch(q, l.lead.name, l.lead.phone, l.lead.email));

  const hrefFor = (v: string) => `/admin/students?status=${v}${q ? `&q=${encodeURIComponent(q)}` : ""}`;

  return (
    <AdminShell title="Students" actions={
        <AddMenu
          label="Add student"
          items={[
            { href: "/admin/students/enquiries/new", label: "New enquiry", hint: "Someone who called or walked in" },
            { href: "/admin/students/new", label: "Enrol student directly", hint: "Skip the enquiry and enrol now" },
          ]}
        />
      }>
      <div className="flex flex-col gap-5">
        <Notice error={first(sp.error)} />

        <Summary columns={3}>
          <StatCard icon={GraduationCap} label="Active learners" value={activeCount} hint={<> {openLeads} enquiries</>} />
          <StatCard icon={Wallet} label="Outstanding dues" value={formatInr(owedInr)} hint={<> {owing.length} learners</>} href="/admin/students?status=dues" />
          <StatCard icon={IdCard} label="Licences expiring (30d)" value={expiring} hint={<> {testsSoon} tests this week</>} />
        </Summary>

        <Toolbar actions={<SearchForm q={q} placeholder={view === "enquiries" ? "Search enquiries" : "Search students"} keep={{ status: view === "active" ? undefined : view }} />}>
          <FilterChips options={CHIP_ORDER.map((v) => ({ value: v, label: STUDENT_VIEW_LABELS[v] }))} active={view} hrefFor={hrefFor} />
        </Toolbar>

        {view === "enquiries" ? (
          <>
            {due.length ? (
              <div className="flex max-h-72 flex-col gap-3 overflow-auto rounded-2xl border bg-card p-5">
                <div className="text-[17px] font-semibold tracking-tight">Follow-ups due ({due.length})</div>
                {due.map(({ lead, bucket }) => (
                  <div key={lead.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <Link href={`/admin/students/enquiries/${lead.id}`} className="font-medium underline-offset-4 hover:underline">
                      {lead.name} <span className="font-normal text-muted-foreground">{lead.phone}</span>
                    </Link>
                    <span className="flex items-center gap-2">
                      <Badge variant={bucket === "overdue" ? "destructive" : "secondary"}>{bucket === "overdue" ? "Overdue" : "Today"}</Badge>
                      <span className="text-muted-foreground">{formatYmd(lead.followUpOn)}</span>
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
            {leadRows.length ? (
              <Table className="directory">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Phone</th>
                    <th>Source</th>
                    <th>Interest</th>
                    <th>Status</th>
                    <th>Follow up</th>
                  </tr>
                </thead>
                <tbody>
                  {leadRows.map(({ lead, courseName }) => (
                    <tr key={lead.id} className={ROW}>
                      <td data-label="Name">
                        <RowLink href={`/admin/students/enquiries/${lead.id}`}>{lead.name}</RowLink>
                      </td>
                      <td data-label="Phone">{lead.phone}</td>
                      <td data-label="Source">{SOURCE_LABELS[lead.source]}</td>
                      <td data-label="Interest">{courseName ?? (lead.vehicleType ? VEHICLE_LABELS[lead.vehicleType] : "—")}</td>
                      <td data-label="Status">
                        <Badge variant={lead.status === "lost" ? "outline" : "secondary"}>{STATUS_LABELS[lead.status]}</Badge>
                      </td>
                      <td data-label="Follow up">{formatYmd(lead.followUpOn)}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : (
              <Empty>{q ? "No enquiries match your search." : "No enquiries yet."}</Empty>
            )}
          </>
        ) : rows.length ? (
          <Table className="directory">
            <thead>
              <tr>
                <th>Student</th>
                <th>Course</th>
                <th>Lessons done / left</th>
                <th>Licence</th>
                <th className="text-right">Balance due</th>
                <th>Documents</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.student.id} className={ROW}>
                  <td data-label="Student">
                    <RowLink href={`/admin/students/${r.student.id}`}>{r.student.name}</RowLink>
                    <div className="text-xs text-muted-foreground">{[r.student.phone, r.student.email].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td data-label="Course">{r.course?.name ?? "—"}</td>
                  <td data-label="Lessons done / left" className="tabular-nums">{r.progress ? (r.progress.left === null ? `${r.progress.done} done` : `${r.progress.done} / ${r.progress.left} left`) : "—"}</td>
                  <td data-label="Licence">{r.licenceStage ? <Badge variant="secondary">{STAGE_LABELS[r.licenceStage]}</Badge> : "—"}</td>
                  <td data-label="Balance due" className="text-right tabular-nums">{r.balanceInr > 0 ? <span className="text-destructive">{formatInr(r.balanceInr)}</span> : formatInr(0)}</td>
                  <td data-label="Documents">
                    {r.documents.complete ? (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400" title="All documents on file">
                        <CheckCircle2Icon className="size-4" />
                        <span className="sr-only">Complete</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-destructive" title={`Missing: ${r.documents.missing.join(", ")}`}>
                        <AlertCircleIcon className="size-4" />
                        <span className="sr-only">Missing: {r.documents.missing.join(", ")}</span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <Empty>{q ? "No students match your search." : view === "dues" ? "Nobody owes anything." : "No students here yet."}</Empty>
        )}
      </div>
    </AdminShell>
  );
}
