import { EnquiryViews } from "@/features/admin/enquiries/enquiry-views";
import { buttonVariants } from "@/components/ui/button";
import { GraduationCap, Wallet, IdCard, Plus } from "lucide-react";
import Link from "next/link";
import { AlertCircleIcon, CheckCircle2Icon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { AdminShell } from "@/components/shell/admin-shell";
import { isOpen } from "@/features/admin/enquiries/logic";
import { listLeads } from "@/features/admin/enquiries/queries";
import { first, Notice } from "@/features/admin/fleet/ui";
import { getLicenceBoard } from "@/features/admin/licence/queries";
import { matchesSearch, pick } from "@/features/admin/list";
import { STAGE_LABELS, STUDENT_VIEW_LABELS, inStudentView, parseStudentView, type StudentView } from "@/features/admin/students/logic";
import { listStudents } from "@/features/admin/students/queries";
import { AddMenu, Summary, Empty, FilterChips, ROW, RowLink, SearchForm, StatCard, Table, Toolbar } from "@/features/admin/ui";
import { formatInr } from "@/lib/format";
import { requireRole } from "@/server/auth/session";
import { ymd } from "@/server/scheduling/rules";

export async function generateMetadata({ searchParams }: PageProps<"/admin/students">) {
  return { title: parseStudentView(pick((await searchParams).status)) === "enquiries" ? "Enquiries" : "Students" };
}
export const dynamic = "force-dynamic";

const CHIP_ORDER: StudentView[] = ["enquiries", "active", "completed", "dues", "all"];

export default async function StudentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("admin");
  const sp = await searchParams;
  const q = pick(sp.q);
  const view = parseStudentView(pick(sp.status));

  const hrefFor = (v: string) => `/admin/students?status=${v}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  const tabs = <FilterChips options={CHIP_ORDER.map(value => ({ value, label: STUDENT_VIEW_LABELS[value] }))} active={view} hrefFor={hrefFor}/>;

  if (view === "enquiries") {
    const leads = await listLeads({});
    return (
      <AdminShell title="Enquiries" actions={
        <Link href="/admin/students/enquiries/new" className={buttonVariants()}>
          <Plus data-icon="inline-start"/> New enquiry
        </Link>
      }>
        <div className="flex min-w-0 flex-col gap-3">
          <Notice error={first(sp.error)}/>
          {tabs}
          <EnquiryViews leads={leads} params={sp} today={ymd(new Date())}/>
        </div>
      </AdminShell>
    );
  }

  const [students, leads, board] = await Promise.all([listStudents(), listLeads({}), getLicenceBoard()]);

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
      <div className="flex flex-col gap-3.5">
        <Notice error={first(sp.error)} />

        <Summary columns={3}>
          <StatCard icon={GraduationCap} label="Active learners" value={activeCount} hint={<> {openLeads} enquiries</>} />
          <StatCard icon={Wallet} label="Outstanding dues" value={formatInr(owedInr)} hint={<> {owing.length} learners</>} href="/admin/students?status=dues" />
          <StatCard icon={IdCard} label="Licences expiring (30d)" value={expiring} hint={<> {testsSoon} tests this week</>} />
        </Summary>

        <Toolbar actions={<SearchForm q={q} placeholder="Search students" keep={{ status: view === "active" ? undefined : view }} />}>
          {tabs}
        </Toolbar>

        {rows.length ? (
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
                        <span>Complete</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-destructive" title={`Missing: ${r.documents.missing.join(", ")}`}>
                        <AlertCircleIcon className="size-4" />
                        <span>{r.documents.missing.length} missing</span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <Empty>{q ? <>No students match your search. <Link className="text-primary underline" href={`/admin/students?status=${view}`}>Clear search</Link></> : view === "dues" ? "Nobody owes anything." : "No students here yet."}</Empty>
        )}
      </div>
    </AdminShell>
  );
}
