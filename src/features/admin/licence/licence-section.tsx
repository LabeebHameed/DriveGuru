import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { F } from "@/features/admin/fleet/ui"
import { bookTest, issueDl, recordLearnersLicence, recordTestResult, setEarlyStage } from "@/features/admin/licence/actions"
import { ModalForm } from "@/features/admin/licence/modal-form"
import type { getLearnerLicence } from "@/features/admin/licence/queries"
import { STAGE_LABEL } from "@/features/admin/licence/stages"
import { Select } from "@/features/admin/ui"
import { Modal } from "@/features/admin/ui/modal"
import { formatYmd } from "@/lib/format"
import { daysBetween } from "@/server/licence/dates"

const EARLY = ["docs_pending", "docs_collected", "ll_applied"]

/**
 * The learner's licence journey on the student page (id="licence", the dashboard alerts link here):
 * paperwork, learner's licence, RTO test, result (with the next step after a fail) and the driving licence.
 */
export function LicenceSection({ d, ready = false, studentName }: { d: NonNullable<Awaited<ReturnType<typeof getLearnerLicence>>>; ready?: boolean; studentName: string }) {
  const { learner: l, today } = d
  const hasLl = !!l.llIssuedOn
  const early = EARLY.includes(l.stage)
  const passed = l.stage === "test_passed" || l.stage === "dl_issued"
  const defaultVehicle = l.testVehicleId ?? l.practiceVehicleId ?? ""
  const left = l.llExpiresOn ? daysBetween(today, l.llExpiresOn) : null
  const expiry = left === null || passed ? null : left < 0 ? { text: "expired", bad: true } : left <= 30 ? { text: left === 0 ? "expires today" : `${left} day${left === 1 ? "" : "s"} left`, bad: left <= 7 } : null

  const bookForm = (
    <ModalForm action={bookTest} className="flex flex-col gap-3">
      <input type="hidden" name="studentId" value={l.studentId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <F label={`Test date${l.testEligibleFrom ? ` (${formatYmd(l.testEligibleFrom)} to ${formatYmd(l.llExpiresOn)})` : ""}`}>
          <Input name="testDate" type="date" required defaultValue={l.testDate ?? ""} min={l.testEligibleFrom ?? undefined} max={l.llExpiresOn ?? undefined} />
        </F>
        <F label="Test car (defaults to the one they practised in)">
          <Select name="testVehicleId" defaultValue={defaultVehicle}>
            <option value="">Practice car</option>
            {d.vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.regNumber})
              </option>
            ))}
          </Select>
        </F>
      </div>
      <p className="text-xs text-muted-foreground">The RTO allows the test 30 days after the learner&apos;s licence and before it expires. Dates outside that window are refused.</p>
      <Button type="submit" className="self-start">
        {l.testDate ? "Rebook test" : "Book test"}
      </Button>
    </ModalForm>
  )

  return (
    <section id="licence" className="flex scroll-mt-20 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-medium">Licence</h2>
        <Badge variant={l.stage === "test_failed" ? "destructive" : "secondary"}>{STAGE_LABEL[l.stage]}</Badge>
        {ready && !passed ? <Badge>Ready for test</Badge> : null}
        {expiry ? <Badge variant={expiry.bad ? "destructive" : "outline"}>LL {expiry.text}</Badge> : null}
      </div>

      {l.stage === "test_failed" ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
          <span>
            <span className="font-medium">Test failed</span> ({l.attempts} attempt{l.attempts === 1 ? "" : "s"}). Next: more practice with extra lessons, then a new test date.
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/admin/schedule?student=${l.studentId}#book`} className={buttonVariants({ size: "sm" })}>
              Book extra lessons
            </Link>
            <Modal title={`Book new test date: ${studentName}`} trigger="Book new test date" triggerVariant="outline">
              {bookForm}
            </Modal>
          </div>
        </div>
      ) : null}

      <div className="flex flex-col divide-y text-sm [&>div]:py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="mr-1 text-xs font-medium text-muted-foreground">Paperwork</span>
            {l.docsComplete ? (
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-700 dark:text-emerald-400">✓ Documents collected</span>
            ) : (
              <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs text-destructive">Missing: {d.missing.map((m) => m.replace("_", " ")).join(", ")}</span>
            )}
          </div>
          {early ? (
            <form action={setEarlyStage} className="flex items-center gap-1.5">
              <input type="hidden" name="studentId" value={l.studentId} />
              <Select name="stage" aria-label="Paperwork stage" defaultValue={l.stage === "docs_pending" && l.docsComplete ? "docs_collected" : l.stage} className="h-7 w-auto text-xs">
                <option value="docs_pending">Docs pending</option>
                <option value="docs_collected">Docs collected</option>
                <option value="ll_applied">LL applied</option>
              </Select>
              <Button type="submit" size="xs" variant="ghost">
                Update
              </Button>
            </form>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="mr-1 text-xs font-medium text-muted-foreground">Learner&apos;s licence</span>
            {hasLl ? (
              <>
                <span className="font-medium tabular-nums">{l.llNumber}</span>
                <span className="text-xs text-muted-foreground">issued {formatYmd(l.llIssuedOn)}</span>
                <span className="text-xs text-muted-foreground">test from {formatYmd(l.testEligibleFrom)}</span>
                <span className="text-xs text-muted-foreground">expires {formatYmd(l.llExpiresOn)}</span>
              </>
            ) : (
              <span className="text-muted-foreground">Not recorded yet</span>
            )}
          </div>
          <Modal title={`Learner's licence: ${studentName}`} trigger={hasLl ? "Edit" : "Record LL"} triggerSize="xs" triggerVariant={hasLl ? "ghost" : "outline"}>
            <ModalForm action={recordLearnersLicence} className="flex flex-col gap-3">
              <input type="hidden" name="studentId" value={l.studentId} />
              <div className="grid gap-3 sm:grid-cols-2">
                <F label="LL number">
                  <Input name="llNumber" required defaultValue={l.llNumber ?? ""} />
                </F>
                <F label="LL issue date">
                  <Input name="llIssuedOn" type="date" required defaultValue={l.llIssuedOn ?? ""} />
                </F>
              </div>
              <p className="text-xs text-muted-foreground">Expiry (6 months) and the earliest test date (30 days) are worked out from the issue date.</p>
              <Button type="submit" className="self-start">
                Save
              </Button>
            </ModalForm>
          </Modal>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="mr-1 text-xs font-medium text-muted-foreground">RTO test</span>
            {l.testDate ? (
              <span className="font-medium">{formatYmd(l.testDate)}</span>
            ) : (
              <span className="text-muted-foreground">{passed ? "Passed" : hasLl ? "No test booked" : "Record the learner's licence first"}</span>
            )}
            {l.testDate ? <span className="text-xs text-muted-foreground">car: {d.vehicles.find((v) => v.id === (l.testVehicleId ?? l.practiceVehicleId))?.name ?? "practice car"}</span> : null}
            <span className="text-xs text-muted-foreground tabular-nums">
              {l.attempts} attempt{l.attempts === 1 ? "" : "s"}
            </span>
          </div>
          {hasLl && !passed ? (
            <Modal title={`${l.testDate ? "Rebook" : "Book"} test: ${studentName}`} trigger={l.testDate ? "Rebook" : "Book test"} triggerSize="xs" triggerVariant={l.testDate ? "ghost" : "outline"}>
              {bookForm}
            </Modal>
          ) : null}
        </div>

        {l.stage === "test_booked" ? (
          <form action={recordTestResult} className="flex flex-wrap items-center justify-between gap-2">
            <input type="hidden" name="studentId" value={l.studentId} />
            <span className="text-xs font-medium text-muted-foreground">Result of the test on {formatYmd(l.testDate)}</span>
            <span className="flex items-center gap-1.5">
              <Button type="submit" name="result" value="pass" size="xs">
                Passed
              </Button>
              <Button type="submit" name="result" value="fail" size="xs" variant="outline">
                Failed
              </Button>
            </span>
          </form>
        ) : null}

        {passed ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="mr-1 text-xs font-medium text-muted-foreground">Driving licence</span>
              {l.dlNumber ? <span className="font-medium tabular-nums">{l.dlNumber}</span> : <span className="text-muted-foreground">Passed. Record the DL number once it is issued.</span>}
            </div>
            <Modal title={`Driving licence: ${studentName}`} trigger={l.dlNumber ? "Edit" : "Mark DL issued"} triggerSize="xs" triggerVariant={l.dlNumber ? "ghost" : "outline"}>
              <ModalForm action={issueDl} className="flex flex-col gap-3">
                <input type="hidden" name="studentId" value={l.studentId} />
                <F label="Driving licence number">
                  <Input name="dlNumber" required defaultValue={l.dlNumber ?? ""} />
                </F>
                <Button type="submit" className="self-start">
                  {l.dlNumber ? "Save" : "Mark DL issued"}
                </Button>
              </ModalForm>
            </Modal>
          </div>
        ) : null}
      </div>
    </section>
  )
}
