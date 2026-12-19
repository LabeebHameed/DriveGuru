import { IconArrowUpRight as ArrowUpRight, IconClock as Clock, IconPhone as Phone } from "@tabler/icons-react";
import Link from "next/link";
import { initials } from "@/features/admin/students/profile-ui";
import { AdminShell } from "@/components/shell/admin-shell";
import { SOURCE_LABELS, STATUS_LABELS, VEHICLE_LABELS, followUpBucket, isOpen } from "@/features/admin/enquiries/logic";
import { listLeads } from "@/features/admin/enquiries/queries";
import { first, Notice } from "@/features/admin/fleet/ui";
import { sendExpiryAlerts } from "@/features/admin/licence/actions";
import { getLicenceBoard } from "@/features/admin/licence/queries";
import { STAGE_LABEL, STAGES, stageCounts } from "@/features/admin/licence/stages";
import { matchesSearch, pick } from "@/features/admin/list";
import { STUDENT_VIEW_LABELS, inStageFilter, inStudentView, learnerStage, parseStageFilter, parseStudentView, type StudentView } from "@/features/admin/students/logic";
import { listStudents } from "@/features/admin/students/queries";
import { AddMenu, Empty, FilterChips, recordPage, SearchForm, StatCard, Toolbar } from "@/features/admin/ui";
import { formatDateTime, formatInr, formatYmd } from "@/lib/format";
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
  const stage = parseStageFilter(pick(sp.stage));
  const alerted = pick(sp.alerted);

  const [students, leads, board] = await Promise.all([listStudents(), listLeads({}), getLicenceBoard()]);
  const today = ymd(new Date());
  const dueOnly = view === "enquiries" && pick(sp.due) === "1";
  const expiring = new Set(board.alerts.expiring.map(l => l.studentId));
  const expiryOnly = pick(sp.expiry) === "1" && view !== "enquiries";
  // Overview numbers always describe the whole school, whatever the list below is filtered to.
  const activeCount = students.filter((r) => r.state === "active").length;
  const openLeads = leads.filter((l) => isOpen(l.lead.status)).length;
  const owing = students.filter((r) => r.balanceInr > 0);
  const owedInr = owing.reduce((s, r) => s + r.balanceInr, 0);
  const testsSoon = board.alerts.testsSoon.length;
  // Stage chips count the learners in the current view and search, so each chip shows what it would list.
  const inView = students.filter((r) => inStudentView(view, r) && (!expiryOnly || expiring.has(r.student.id)) && matchesSearch(q, r.student.name, r.student.phone, r.student.email));
  const stageTotals = stageCounts(inView.map(learnerStage));
  const readyInView = inView.filter((r) => r.ready).length;
  const rows = inView
    .filter((r) => inStageFilter(stage, r))
    .sort((a, b) => (view === "dues" ? b.balanceInr - a.balanceInr : 0));
  const leadRows = leads.filter((l) => l.lead.status !== "converted" && matchesSearch(q, l.lead.name, l.lead.phone, l.lead.email));

  const due = leadRows.filter(({lead}) => followUpBucket(lead, today));
  const pipeline = (dueOnly ? due : leadRows).sort((a,b) => (a.lead.followUpOn ?? "z").localeCompare(b.lead.followUpOn ?? "z"));
  const href = (v: string, st: string | null) => {
    const params = new URLSearchParams({ status: v });
    if (st) params.set("stage", st);
    if (q) params.set("q", q);
    return `/admin/students?${params}`;
  };
  const hrefFor = (v: string) => href(v, v === "enquiries" ? null : stage);
  const stageOptions = [
    { value: "", label: "All stages" },
    ...STAGES.map((s) => ({ value: s, label: `${STAGE_LABEL[s]} (${stageTotals[s]})` })),
    { value: "ready", label: `Ready for test (${readyInView})` },
  ];
  const list = hrefFor(view) + (dueOnly ? "&due=1" : expiryOnly ? "&expiry=1" : "");
  const page = recordPage(rows.length, pick(sp.page), list);
  const back = encodeURIComponent(list + (pick(sp.page) ? "&page=" + (page.start/10+1) : ""));
  const stages = ["new","contacted","trial_booked","lost"] as const;
  const actions = {new:"Contact learner", contacted:"Arrange trial", trial_booked:"Review trial", lost:"Review enquiry"};
  return (
    <AdminShell title="Students">
      <div className="flex flex-col gap-6">
        <Notice error={first(sp.error)}>
          {alerted === undefined ? null : Number(alerted) > 0 ? `Sent ${alerted} licence alert${Number(alerted) === 1 ? "" : "s"} to learners and admins.` : "No licence alerts to send right now."}
        </Notice>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard label="Active learners" value={activeCount} hint={`${openLeads} enquiries`} />
          <Link href="/admin/students?status=dues" className="rounded-2xl focus-visible:ring-2 focus-visible:ring-ring">
            <StatCard label="Outstanding dues" value={formatInr(owedInr)} hint={`${owing.length} learners`} className="h-full" />
          </Link>
          <Link href="/admin/students?expiry=1" className="rounded-2xl focus-visible:ring-2 focus-visible:ring-ring">
            <StatCard label="Licences expiring in 30 days" value={expiring.size} hint={`${testsSoon} tests this week`} className="h-full" />
          </Link>
        </div>

        <Toolbar
          actions={
            <>
              <SearchForm q={q} placeholder={view === "enquiries" ? "Search enquiries" : "Search learners"} keep={{ due: dueOnly ? "1" : undefined, expiry: expiryOnly ? "1" : undefined, stage: stage ?? undefined, status: view === "active" ? undefined : view }} />
              <AddMenu
                label="Add"
                items={[
                  { href: "/admin/students/enquiries/new", label: "New enquiry", hint: "Someone who called or walked in" },
                  { href: "/admin/students/new", label: "Enrol student directly", hint: "Skip the enquiry and enrol now" },
                ]}
              />
            </>
          }
        >
          <FilterChips options={CHIP_ORDER.map((v) => ({ value: v, label: STUDENT_VIEW_LABELS[v] }))} active={view} hrefFor={hrefFor} />
        </Toolbar>

        {view === "enquiries" ? null : <FilterChips options={stageOptions} active={stage ?? ""} hrefFor={(v) => href(view, v || null) + (expiryOnly ? "&expiry=1" : "")} />}

        {view === "enquiries" ? (
          <>
            <Link className="work-chip" aria-current={dueOnly ? "true" : undefined} href={hrefFor(view) + (dueOnly ? "" : "&due=1")}>
              <Clock size={15}/> Follow-ups due · {due.length}
            </Link>
            {pipeline.length ? <div className="work-board pipeline">
              {stages.map(stage => {
                const group = pipeline.filter(({lead}) => lead.status === stage);
                if (!group.length && dueOnly) return null;
                return <section key={stage}>
                  <h2>{STATUS_LABELS[stage]} <small>{group.length}</small></h2>
                  {!group.length && <Empty>No enquiries here.</Empty>}
                  {group.map(({lead,courseName}) => {
                    const bucket = followUpBucket(lead,today);
                    return <Link className="work-ticket" key={lead.id} href={`/admin/students/enquiries/${lead.id}?back=${back}`}>
                      <strong>{lead.name}</strong>
                      <span><Phone size={13}/> {lead.phone}</span>
                      <span>{courseName ?? (lead.vehicleType ? VEHICLE_LABELS[lead.vehicleType] : "Undecided")} · {SOURCE_LABELS[lead.source]}</span>
                      {lead.followUpOn && stage !== "lost" && <span className={bucket === "overdue" ? "work-danger" : bucket ? "work-warn" : ""}>
                        {bucket === "overdue" ? "Overdue" : bucket ? "Due today" : "Follow up"} · {formatYmd(lead.followUpOn)}
                      </span>}
                      <b>{bucket ? "Follow up" : actions[stage]} <ArrowUpRight size={15}/></b>
                    </Link>;
                  })}
                </section>;
              })}
            </div> : <Empty>{dueOnly ? "No follow-ups due." : "No enquiries match this view."}</Empty>}
          </>
        ) : <>
          <div className="work-line">
            <h2>{rows.length} learners</h2>
            <Link className="work-chip" aria-current={expiryOnly ? "true" : undefined} href={hrefFor("all") + (expiryOnly ? "" : "&expiry=1")}>
              <Clock size={15}/> Licence expiring in 30 days · {expiring.size}
            </Link>
            <form action={sendExpiryAlerts}>
              <input type="hidden" name="returnTo" value="/admin/students" />
              <button type="submit" className="work-chip" title="Notify learners and admins about expiring licences and learners now eligible for the RTO test">Send licence alerts</button>
            </form>
          </div>
          {rows.length ? <div className="roster">
            <div className="learner roster-head"><span>Learner</span><span>Course progress</span><span>Next milestone</span><span>Attention</span></div>
            {rows.slice(page.start,page.end).map(r => {
              const id = r.student.id;
              const licence = board.learners.find(l => l.studentId === id);
              const progress = r.progress;
              const link = `/admin/students/${id}?back=${back}`;
              const expiry = licence?.llExpiresOn;
              const test = licence?.stage === "test_booked" && licence.testDate;
              const milestone = test ? link + "#licence" : !r.next && r.activeEnrollment
                ? "/admin/schedule?learner=" + r.activeEnrollment : link + "#lessons";
              return <div key={id} className="learner">
                <Link href={link}><span className="admin-initials">{initials(r.student.name)}</span>
                  <strong>{r.student.name}</strong><small>{r.course?.name ?? "No course"}</small>
                </Link>
                <div>{progress?.total ? <>
                  <span>{progress.done} of {progress.total} lessons</span>
                  <progress max={progress.total} value={progress.done} aria-label="Course progress"/>
                </> : progress ? `${progress.done} completed` : "No enrolment"}</div>
                <Link href={milestone}>{test ? "Test · " + formatYmd(test)
                  : r.next ? formatDateTime(r.next) : r.activeEnrollment ? "Schedule lesson" : r.state}
                  <small>{STAGE_LABEL[learnerStage(r)]}{r.ready ? " · Ready for test" : ""}</small>
                </Link>
                <div className="attention">
                  {expiring.has(id) && expiry && <Link href={link+"#licence"} className={expiry < today ? "work-danger" : "work-warn"}>{expiry < today ? "Expired" : "Expires"} · {formatYmd(expiry)}</Link>}
                  {r.balanceInr > 0 && <Link className="work-warn" href={link+"#billing"}>{formatInr(r.balanceInr)} due</Link>}
                  {!r.documents.complete && <Link href={link+"#documents"}>{r.documents.missing.length} missing documents</Link>}
                  {!expiring.has(id) && !r.balanceInr && r.documents.complete && <span className="work-success">Up to date</span>}
                </div>
              </div>;
            })}
          </div> : <Empty>No students match this view.</Empty>}
          {page.controls}
        </>}
      </div>
    </AdminShell>
  );
}
