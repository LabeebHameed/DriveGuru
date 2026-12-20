import Link from "next/link";
import { IconPlus as PlusIcon } from "@tabler/icons-react";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminShell } from "@/components/shell/admin-shell";
import { InvoiceForm } from "@/features/admin/billing/invoice-form";
import { METHODS, METHOD_LABEL } from "@/features/admin/billing/labels";
import { recordLearnerPayment } from "@/features/admin/billing/actions";
import { SOURCE_LABELS } from "@/features/admin/enquiries/logic";
import { first, Notice } from "@/features/admin/fleet/ui";
import { LicenceSection } from "@/features/admin/licence/licence-section";
import { getLearnerLicence } from "@/features/admin/licence/queries";
import { ActionForm, FormField } from "@/features/admin/students/action-form";
import { cancelPracticeTest, changeEnrollmentStatus, enrolInCourse, schedulePracticeTest, toggleDocumentVerified, uploadDocument } from "@/features/admin/students/actions";
import { DOC_LABELS, REQUIRED_DOCS, pct, summariseSkills, weakestSkills } from "@/features/admin/students/logic";
import { STAGE_LABEL } from "@/features/admin/licence/stages";
import { ymd } from "@/server/scheduling/rules";
import { ProfileInline } from "@/features/admin/students/profile-inline";
import { getPendingPracticeTests, getStudentDetail } from "@/features/admin/students/queries";
import { Empty, Select, Table } from "@/features/admin/ui";
import { Modal, RowModal } from "@/features/admin/ui/modal";
import { formatDate, formatDateTime, formatInr, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PRACTICE_PASS_PCT, READY_STREAK, SKILLS } from "@/server/domain/skills";
import { requireRole } from "@/server/auth/session";

export const metadata = { title: "Student" };
export const dynamic = "force-dynamic";

const ENROLLMENT_STATUSES = ["active", "completed", "cancelled"] as const;
const statusVariant = { active: "default", completed: "secondary", cancelled: "outline" } as const;
const invoiceVariant = { unpaid: "destructive", partial: "secondary", paid: "default", void: "outline" } as const;

export default async function StudentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireRole("admin");
  const { id } = await params;
  const sp = await searchParams;
  const d = await getStudentDetail(id);
  if (!d) notFound();
  const result = first(sp.result);
  const back = first(sp.back);
  const { student, options } = d;
  const [pendingTests, licence] = await Promise.all([getPendingPracticeTests(student.id), getLearnerLicence(id)]);
  const skillSummary = summariseSkills(d.notes);
  const weakest = new Set(weakestSkills(skillSummary));
  const recentTests = d.practiceTests.slice(0, 5);
  const passedLicence = licence?.learner.stage === "test_passed" || licence?.learner.stage === "dl_issued";

  const photo = d.documents.find((x) => x.type === "photo" && x.isImage);
  const billed = d.invoices.filter((i) => i.status !== "void").reduce((a, i) => a + i.totalInr, 0);
  const paid = d.invoices.reduce((a, i) => a + i.paidInr, 0);
  const latestOfType = (t: string) => d.documents.find((x) => x.type === t);
  const extraDocTypes = [...new Set(d.documents.map((x) => x.type))].filter((t) => !(REQUIRED_DOCS as readonly string[]).includes(t));

  const now = new Date();
  const active = d.enrolments.find(e => e.enrollment.status === "active")
  const upcoming = d.lessons.filter((x) => x.lesson.status === "scheduled" && x.lesson.startsAt >= now).sort((a, b) => +a.lesson.startsAt - +b.lesson.startsAt);
  const past = d.lessons.filter((x) => !(x.lesson.status === "scheduled" && x.lesson.startsAt >= now)).sort((a, b) => +b.lesson.startsAt - +a.lesson.startsAt);
  const ordered = [...upcoming, ...past];
  const LESSON_ROWS = 6;

  const statusBadge = (l: (typeof d.lessons)[number]["lesson"]) => (
    <span className="flex gap-1.5">
      <Badge variant={l.status === "completed" ? "secondary" : l.status === "scheduled" ? "default" : "destructive"}>{l.status.replace("_", " ")}</Badge>
      {l.lateCancel ? <Badge variant="destructive">late cancel</Badge> : null}
    </span>
  );

  const lessonTable = (rows: typeof d.lessons) => (
    <Table>
      <thead>
        <tr>
          <th>Date</th>
          <th>Instructor</th>
          <th>Vehicle</th>
          <th>Type</th>
          <th>Status</th>
          <th className="text-right">Report</th>
          <th className="w-0 !p-0" aria-hidden />
        </tr>
      </thead>
      <tbody>
        {rows.map(({ lesson: l, instructorName, vehicleName, note }) => (
          <RowModal
            key={l.id}
            title={
              <span className="flex flex-col">
                <span>
                  {formatDate(l.startsAt)}, {formatTime(l.startsAt)}
                </span>
                <span className="text-sm font-normal text-muted-foreground capitalize">{l.kind.replace("_", " ")} lesson</span>
              </span>
            }
            cells={
              <>
                <td className="whitespace-nowrap">
                  {formatDate(l.startsAt)}, {formatTime(l.startsAt)} <span className="text-muted-foreground">· {l.durationMinutes} min</span>
                </td>
                <td className="whitespace-nowrap">{instructorName}</td>
                <td className="whitespace-nowrap text-muted-foreground">{vehicleName ?? "—"}</td>
                <td className="capitalize">{l.kind.replace("_", " ")}</td>
                <td>{statusBadge(l)}</td>
                <td className="text-right">{note ? <span className="text-sm font-medium tabular-nums">{note.overall}/5</span> : <span className="text-muted-foreground">—</span>}</td>
              </>
            }
          >
            <div className="flex flex-col gap-5 text-sm">
              <Link className="work-chip" href={`/admin/schedule?date=${ymd(l.startsAt)}&lesson=${l.id}`}>Open in Schedule</Link>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-2xl bg-muted/40 p-4">
                <div>
                  <dt className="text-xs text-muted-foreground">Instructor</dt>
                  <dd className="font-medium">{instructorName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Vehicle</dt>
                  <dd className="font-medium">{vehicleName ?? "—"}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Duration</dt>
                  <dd className="font-medium">{l.durationMinutes} min</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Status</dt>
                  <dd>{statusBadge(l)}</dd>
                </div>
              </dl>
              {note ? (
                <>
                  <div className="flex items-center gap-4">
                    <div className="flex size-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-primary/10">
                      <span className="text-2xl font-semibold tabular-nums">{note.overall}</span>
                      <span className="text-[10px] text-muted-foreground">out of 5</span>
                    </div>
                    <div>
                      <div className="font-medium">Overall</div>
                      <div className="text-muted-foreground">Rated by {instructorName} after the lesson</div>
                    </div>
                  </div>
                  {Object.keys(note.skills).length ? (
                    <section className="flex flex-col gap-2">
                      <h3 className="text-xs font-medium text-muted-foreground">Skills practised</h3>
                      <ul className="flex flex-col gap-2">
                        {Object.entries(note.skills)
                          .sort((x, y) => x[1] - y[1])
                          .map(([k, v]) => (
                            <li key={k} className="grid grid-cols-[9rem_1fr_2.5rem] items-center gap-3">
                              <span className={cn(v <= 2 && "font-medium text-destructive")}>{SKILLS[k as keyof typeof SKILLS] ?? k}</span>
                              <span className="h-2 rounded-full bg-muted">
                                <span className={cn("block h-2 rounded-full", v <= 2 ? "bg-destructive" : "bg-primary")} style={{ width: `${(v / 5) * 100}%` }} />
                              </span>
                              <span className="text-right tabular-nums text-muted-foreground">{v}/5</span>
                            </li>
                          ))}
                      </ul>
                    </section>
                  ) : null}
                  {note.remarks ? (
                    <section className="flex flex-col gap-2">
                      <h3 className="text-xs font-medium text-muted-foreground">Instructor&rsquo;s remarks</h3>
                      <p className="rounded-xl border-l-2 border-primary bg-muted/40 px-3 py-2">{note.remarks}</p>
                    </section>
                  ) : null}
                </>
              ) : (
                <p className="text-muted-foreground">{l.status === "scheduled" ? "This lesson hasn't happened yet." : "No report was written for this lesson."}</p>
              )}
            </div>
          </RowModal>
        ))}
      </tbody>
    </Table>
  );

  return (
    <AdminShell title={student.name}>
      <div className="flex flex-col gap-4">
        <Notice error={first(sp.error)}>
          {result === "pass"
            ? "Result saved: passed. The learner was sent a review request and a next-course offer."
            : result === "fail"
              ? "Result saved: failed. The learner was told extra lessons and a new test date follow."
              : first(sp.ok) ?? (first(sp.saved) ? "Saved." : null)}
        </Notice>

        <div className="record-summary">
          <Link href={upcoming.length ? `/admin/schedule?date=${ymd(upcoming[0]!.lesson.startsAt)}&lesson=${upcoming[0]!.lesson.id}` : active ? "/admin/schedule?learner=" + active.enrollment.id : "/admin/schedule"}>
            Next lesson<strong>{upcoming.length ? formatDateTime(upcoming[0]!.lesson.startsAt) : "Find a time"}</strong></Link>
          <a href="#licence">Licence progress<strong>{licence ? STAGE_LABEL[licence.learner.stage] : "No case"}</strong></a>
          <a href="#billing">Balance due<strong className={d.balanceInr ? "work-warn" : "work-success"}>{formatInr(d.balanceInr)}</strong></a>
        </div>
        <nav className="day-switch"><a href="#lessons">Lessons</a><a href="#documents">Documents</a><a href="#billing">Invoices & payments</a></nav>
        <section className="flex flex-col gap-4 rounded-2xl p-5 ring-1 ring-foreground/10">
          <ProfileInline
            student={{
              id: student.id,
              name: student.name,
              phone: student.phone,
              email: student.email,
              gender: student.gender,
              dateOfBirth: student.dateOfBirth,
              address: student.address,
              guardianName: student.guardianName,
              guardianPhone: student.guardianPhone,
              guardianEmail: student.guardianEmail,
              active: student.active,
            }}
            photoUrl={photo ? `/admin/students/${student.id}/documents/${photo.id}` : null}
            joined={formatDate(student.createdAt)}
          />

          <div className="flex flex-col divide-y border-t text-sm [&>div]:py-2">
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">Enrolment</span>
                <Modal title="Enrol in another course" trigger={<PlusIcon />} triggerSize="icon-xs" triggerLabel="Enrol in another course">
                  <ActionForm action={enrolInCourse} submitLabel="Enrol and invoice" resetOnSuccess>
                    <input type="hidden" name="studentId" value={student.id} />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <FormField label="Course" htmlFor="e-course" className="sm:col-span-2">
                        <Select id="e-course" name="courseId" required defaultValue="">
                          <option value="" disabled>
                            Choose…
                          </option>
                          {options.courses.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({formatInr(c.priceInr)}
                              {c.lessonCount === null ? " / lesson" : ""})
                            </option>
                          ))}
                        </Select>
                      </FormField>
                      <FormField label="Lessons (refresher only)" htmlFor="e-lessons">
                        <Input id="e-lessons" name="lessons" type="number" min={1} />
                      </FormField>
                      <FormField label="Instructor" htmlFor="e-instructor">
                        <Select id="e-instructor" name="instructorId" defaultValue="">
                          <option value="">Assign later</option>
                          {options.instructors.map((i) => (
                            <option key={i.id} value={i.id}>
                              {i.name}
                            </option>
                          ))}
                        </Select>
                      </FormField>
                      <FormField label="Vehicle" htmlFor="e-vehicle">
                        <Select id="e-vehicle" name="vehicleId" defaultValue="">
                          <option value="">Assign later</option>
                          {options.vehicles.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.name}
                            </option>
                          ))}
                        </Select>
                      </FormField>
                    </div>
                  </ActionForm>
                </Modal>
              </div>
              {d.enrolments.length ? (
                d.enrolments.map(({ enrollment: e, course, progress, driveMinutes, instructorName, vehicleName }) => (
                  <div key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-medium" title={[instructorName, vehicleName, e.pickupAddress && `pickup: ${e.pickupAddress}`].filter(Boolean).join(" · ")}>
                      {course.name}
                    </span>
                    {progress.total ? (
                      <span className="flex items-center gap-2" title={`${progress.done} of ${progress.total} lessons used`}>
                        <span className="h-1.5 w-24 rounded-full bg-muted">
                          <span className="block h-1.5 rounded-full bg-primary" style={{ width: `${Math.min(100, (progress.done / progress.total) * 100)}%` }} />
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {progress.done}/{progress.total}
                        </span>
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">{progress.done} lessons</span>
                    )}
                    {driveMinutes.done > 0 || driveMinutes.total ? (
                      <span className="text-xs text-muted-foreground tabular-nums" title="Minutes at the wheel: logged turns where there are any, else booked minutes">
                        {driveMinutes.done}
                        {driveMinutes.total ? `/${driveMinutes.total}` : ""} drive min
                      </span>
                    ) : null}
                    {e.signedName && e.signedAt ? (
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-700 dark:text-emerald-400" title={`Signed by ${e.signedName} on ${formatDateTime(e.signedAt)}`}>
                        ✓ Signed
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-700 dark:text-amber-400">Awaiting signature</span>
                    )}
                    <span className="flex-1" />
                    <Badge variant={statusVariant[e.status]}>{e.status}</Badge>
                    <Modal title={`Change status: ${course.name}`} trigger="Change status" triggerSize="xs" triggerVariant="ghost">
                      <ActionForm action={changeEnrollmentStatus} submitLabel="Update status">
                        <input type="hidden" name="enrollmentId" value={e.id} />
                        <FormField label="Status" htmlFor={`s-${e.id}`}>
                          <Select id={`s-${e.id}`} name="status" defaultValue={e.status}>
                            {ENROLLMENT_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </Select>
                        </FormField>
                      </ActionForm>
                    </Modal>
                  </div>
                ))
              ) : (
                <span className="text-muted-foreground">Not enrolled in a course.</span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div id="documents" className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-medium text-muted-foreground">Documents</span>
                {REQUIRED_DOCS.map((t) => {
                  const doc = latestOfType(t);
                  return doc ? (
                    <a
                      key={t}
                      href={`/admin/students/${student.id}/documents/${doc.id}?download=1`}
                      download
                      title={`Download ${DOC_LABELS[t]} (${doc.verified ? "verified" : "not verified yet"})`}
                      className={cn("rounded-full px-2 py-0.5 text-xs hover:underline", doc.verified ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-muted text-muted-foreground")}
                    >
                      ✓ {DOC_LABELS[t]}
                    </a>
                  ) : (
                    <span key={t} className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs text-destructive">
                      ✗ {DOC_LABELS[t]}
                    </span>
                  );
                })}
                {extraDocTypes.map((t) => {
                  const doc = latestOfType(t)!;
                  return (
                    <a
                      key={t}
                      href={`/admin/students/${student.id}/documents/${doc.id}?download=1`}
                      download
                      title={`Download ${DOC_LABELS[t] ?? t}`}
                      className={cn("rounded-full px-2 py-0.5 text-xs hover:underline", doc.verified ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-muted text-muted-foreground")}
                    >
                      ✓ {DOC_LABELS[t] ?? t}
                    </a>
                  );
                })}
              </div>
              <Modal title="Documents" trigger="Upload" triggerSize="xs">
                <ActionForm action={uploadDocument} submitLabel="Upload" pendingLabel="Uploading…" resetOnSuccess variant="outline">
                  <input type="hidden" name="studentId" value={student.id} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField label="Type" htmlFor="d-type">
                      <Select id="d-type" name="type" defaultValue="id_proof">
                        {Object.entries(DOC_LABELS).map(([k, l]) => (
                          <option key={k} value={k}>
                            {l}
                          </option>
                        ))}
                      </Select>
                    </FormField>
                    <FormField label="File (image or PDF, up to 2 MB)" htmlFor="d-file">
                      <input id="d-file" name="file" type="file" accept="image/*,application/pdf" required className="text-sm" />
                    </FormField>
                  </div>
                </ActionForm>
                {d.documents.length ? (
                  <ul className="flex flex-col divide-y border-t text-sm">
                    {d.documents.map((doc) => (
                      <li key={doc.id} className="flex items-center justify-between gap-2 py-2">
                        <span className="min-w-0">
                          <span className="font-medium">{DOC_LABELS[doc.type] ?? doc.type}</span>{" "}
                          <a href={`/admin/students/${student.id}/documents/${doc.id}`} target="_blank" rel="noreferrer" className="truncate text-muted-foreground underline underline-offset-4">
                            {doc.fileName ?? "View"}
                          </a>{" "}
                          <a href={`/admin/students/${student.id}/documents/${doc.id}?download=1`} download className="text-xs underline underline-offset-4">
                            Download
                          </a>
                        </span>
                        <form action={toggleDocumentVerified} className="flex items-center gap-2">
                          <input type="hidden" name="documentId" value={doc.id} />
                          {doc.verified ? <Badge variant="secondary">Verified</Badge> : <Badge variant="outline">Unverified</Badge>}
                          <Button type="submit" size="xs" variant="ghost">
                            {doc.verified ? "Unverify" : "Verify"}
                          </Button>
                        </form>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Modal>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-1 text-xs font-medium text-muted-foreground">Practice test</span>
                {pendingTests.length ? (
                  pendingTests.map((t) => (
                    <form key={t.id} action={cancelPracticeTest} className="flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs">
                      <input type="hidden" name="bookingId" value={t.id} />
                      <input type="hidden" name="studentId" value={student.id} />
                      {formatDate(t.scheduledFor)}, {formatTime(t.scheduledFor)}
                      <button type="submit" className="text-muted-foreground hover:text-destructive" aria-label="Cancel this practice test">
                        ✕
                      </button>
                    </form>
                  ))
                ) : (
                  <span className="text-muted-foreground">None scheduled</span>
                )}
              </div>
              <Modal title="Schedule practice test" trigger="Schedule" triggerSize="xs">
                <ActionForm action={schedulePracticeTest} submitLabel="Schedule" resetOnSuccess>
                  <input type="hidden" name="studentId" value={student.id} />
                  <FormField label="Date and time" htmlFor="pt-when">
                    <Input id="pt-when" name="scheduledFor" type="datetime-local" required />
                  </FormField>
                  <p className="text-xs text-muted-foreground">The learner takes the road signs and rules test on their phone and gets a notification now.</p>
                </ActionForm>
              </Modal>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div id="billing" className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="mr-1 text-xs font-medium text-muted-foreground">Payments</span>
                {d.balanceInr > 0 ? (
                  <span className="font-semibold text-destructive tabular-nums">{formatInr(d.balanceInr)} pending</span>
                ) : (
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-700 dark:text-emerald-400">✓ Fully paid</span>
                )}
                <span className="text-xs text-muted-foreground tabular-nums">
                  {formatInr(paid)} paid of {formatInr(billed)}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <Modal title="New invoice" trigger="New invoice" triggerSize="xs" className="max-w-3xl">
                  <InvoiceForm studentId={student.id} />
                </Modal>
                <Modal title="Invoices" trigger="View invoices" triggerSize="xs" triggerVariant="ghost">
                  {d.invoices.length ? (
                    <ul className="flex flex-col divide-y text-sm">
                      {d.invoices.map((inv) => (
                        <li key={inv.id} className="flex items-center justify-between gap-2 py-2">
                          <Link href={`/admin/students/${student.id}/invoices/${inv.id}${back ? "?back=" + encodeURIComponent(back) : ""}`} className="font-medium underline underline-offset-4">
                            {inv.number}
                          </Link>
                          <span className="flex items-center gap-3 text-muted-foreground">
                            <span>{formatDate(inv.issuedAt)}</span>
                            <span className="tabular-nums">{formatInr(inv.totalInr)}</span>
                            <Badge variant={invoiceVariant[inv.status]}>{inv.status}</Badge>
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Empty>No invoices.</Empty>
                  )}
                </Modal>
                <Modal title="New payment" trigger="New payment" triggerSize="xs">
                  <ActionForm key={d.balanceInr} action={recordLearnerPayment} submitLabel="Record payment">
                    <input type="hidden" name="studentId" value={student.id} />
                    <div className="grid gap-3 sm:grid-cols-3">
                      <FormField label="Amount (INR)" htmlFor="pay-amount">
                        <Input id="pay-amount" name="amountInr" type="number" min={1} required defaultValue={d.balanceInr > 0 ? d.balanceInr : undefined} />
                      </FormField>
                      <FormField label="Method" htmlFor="pay-method">
                        <Select id="pay-method" name="method" defaultValue="cash">
                          {METHODS.map((m) => (
                            <option key={m} value={m}>
                              {METHOD_LABEL[m]}
                            </option>
                          ))}
                        </Select>
                      </FormField>
                      <FormField label="Reference" htmlFor="pay-ref">
                        <Input id="pay-ref" name="reference" placeholder="UPI ref / receipt no." />
                      </FormField>
                    </div>
                    <p className="text-xs text-muted-foreground">Goes against the oldest invoice with a balance.</p>
                  </ActionForm>
                </Modal>
              </div>
            </div>
          </div>

          {d.leads.length ? (
            <p className="text-xs text-muted-foreground">
              Came in as an enquiry via {SOURCE_LABELS[d.leads[0]!.source]} on {formatDateTime(d.leads[0]!.createdAt)}.{" "}
              <Link href={`/admin/students/enquiries/${d.leads[0]!.id}`} className="underline underline-offset-4">
                View enquiry
              </Link>
            </p>
          ) : null}
        </section>

        <section className="flex flex-col gap-3 rounded-2xl p-5 ring-1 ring-foreground/10">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-medium">Progress</h2>
            {d.ready && !passedLicence ? <Badge>Ready for test</Badge> : null}
          </div>
          <div className="grid gap-5 text-sm md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">Practice tests</span>
              {recentTests.length ? (
                <>
                  <ul className="flex flex-wrap gap-1.5">
                    {recentTests.map((t) => {
                      const p = pct(t.score, t.total);
                      return (
                        <li
                          key={t.id}
                          title={formatDateTime(t.takenAt)}
                          className={cn("rounded-full px-2 py-0.5 text-xs tabular-nums", p >= PRACTICE_PASS_PCT ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-destructive/10 text-destructive")}
                        >
                          {t.score}/{t.total} · {p}%
                        </li>
                      );
                    })}
                  </ul>
                  <p className="text-xs text-muted-foreground">
                    {d.ready
                      ? `Passed the last ${READY_STREAK} practice tests (${PRACTICE_PASS_PCT}% or more).`
                      : `Ready for the real test after ${READY_STREAK} passes (${PRACTICE_PASS_PCT}%+) in a row. Latest first.`}
                  </p>
                </>
              ) : (
                <span className="text-muted-foreground">No practice tests taken yet.</span>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">Skills (average rating from lesson reports)</span>
              {skillSummary.length ? (
                <>
                  <ul className="flex flex-col gap-1.5">
                    {[...skillSummary]
                      .sort((a, b) => a.average - b.average)
                      .map((s) => (
                        <li key={s.key} className="grid grid-cols-[8rem_1fr_2rem] items-center gap-3">
                          <span className={cn("truncate", weakest.has(s.key) && "font-medium text-destructive")}>{s.label}</span>
                          <span className="h-1.5 rounded-full bg-muted">
                            <span className={cn("block h-1.5 rounded-full", s.average < 3 ? "bg-destructive" : "bg-primary")} style={{ width: `${(s.average / 5) * 100}%` }} />
                          </span>
                          <span className="text-right text-xs text-muted-foreground tabular-nums" title={`${s.count} rating${s.count === 1 ? "" : "s"}, latest ${s.latest}/5`}>
                            {s.average}
                          </span>
                        </li>
                      ))}
                  </ul>
                  {weakest.size ? <p className="text-xs text-muted-foreground">Needs work: {[...weakest].map((k) => SKILLS[k as keyof typeof SKILLS] ?? k).join(", ")}.</p> : null}
                </>
              ) : (
                <span className="text-muted-foreground">No lesson reports yet.</span>
              )}
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <div id="lessons" className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-medium">
              Lessons <span className="font-normal text-muted-foreground">· {upcoming.length} upcoming</span>
            </h2>
            {ordered.length > LESSON_ROWS ? (
              <Modal title={`All lessons · ${student.name}`} trigger={`View all ${ordered.length}`} triggerSize="xs" triggerVariant="ghost" className="max-w-4xl">
                {lessonTable(ordered)}
              </Modal>
            ) : null}
          </div>
          {ordered.length ? lessonTable(ordered.slice(0, LESSON_ROWS)) : <Empty>No lessons yet.</Empty>}
        </section>
      </div>
      {licence && <details className="licence-tools" open={first(sp.ok) || first(sp.error) || result || first(sp.saved) ? true : undefined}><summary>Licence records & driving test</summary><LicenceSection d={licence} ready={d.ready} studentName={student.name} /></details>}
    </AdminShell>
  );
}
