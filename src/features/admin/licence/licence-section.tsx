import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { F } from "@/features/admin/fleet/ui"
import { bookTest, issueDl, recordLearnersLicence, recordTestResult, setEarlyStage } from "@/features/admin/licence/actions"
import type { getLearnerLicence } from "@/features/admin/licence/queries"
import { STAGE_LABEL } from "@/features/admin/licence/stages"
import { Section, Select } from "@/features/admin/ui"
import { formatYmd } from "@/lib/format"

const box = "flex flex-wrap items-end gap-3 rounded-2xl p-4 ring-1 ring-foreground/10"

/** The learner's licence journey on the student page: summary, paperwork stage, LL record, RTO test, result and DL. */
export function LicenceSection({ d }: { d: NonNullable<Awaited<ReturnType<typeof getLearnerLicence>>> }) {
  const { learner: l } = d
  const hasLl = !!l.llIssuedOn
  const defaultVehicle = l.testVehicleId ?? l.practiceVehicleId ?? ""

  return (
    <div id="licence" className="scroll-mt-20">
      <Section title="Licence">
        {l.stage === "test_failed" ? (
          <p className="flex flex-wrap items-center gap-3 rounded-2xl bg-amber-500/10 p-4 text-sm">
            Test failed ({l.attempts} attempt{l.attempts === 1 ? "" : "s"}). Add extra lessons, then book a new test date below.
            <Link href="/admin/schedule" className="font-medium underline underline-offset-4">
              Book extra lessons
            </Link>
          </p>
        ) : null}

        <dl className="grid gap-3 rounded-2xl p-4 text-sm ring-1 ring-foreground/10 sm:grid-cols-3 lg:grid-cols-5">
          {(
            [
              ["Stage", STAGE_LABEL[l.stage]],
              ["Documents", l.docsComplete ? "Collected" : `Missing: ${d.missing.map((m) => m.replace("_", " ")).join(", ")}`],
              ["LL number", l.llNumber ?? "—"],
              ["LL issued", formatYmd(l.llIssuedOn)],
              ["LL expires", formatYmd(l.llExpiresOn)],
              ["Test from", formatYmd(l.testEligibleFrom)],
              ["Test date", formatYmd(l.testDate)],
              ["Attempts", String(l.attempts)],
              ["DL number", l.dlNumber ?? "—"],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>

        <form action={setEarlyStage} className={box}>
          <input type="hidden" name="studentId" value={l.studentId} />
          <F label="Paperwork stage (before the LL is issued)">
            <Select name="stage" defaultValue={l.stage === "docs_pending" || l.stage === "docs_collected" || l.stage === "ll_applied" ? l.stage : "ll_applied"}>
              <option value="docs_pending">Docs pending</option>
              <option value="docs_collected">Docs collected</option>
              <option value="ll_applied">LL applied</option>
            </Select>
          </F>
          <Button type="submit" variant="outline">
            Update
          </Button>
        </form>

        <form action={recordLearnersLicence} className={box}>
          <input type="hidden" name="studentId" value={l.studentId} />
          <F label="LL number">
            <Input name="llNumber" required defaultValue={l.llNumber ?? ""} />
          </F>
          <F label="LL issue date">
            <Input name="llIssuedOn" type="date" required defaultValue={l.llIssuedOn ?? ""} />
          </F>
          <Button type="submit">Record LL</Button>
          <p className="w-full text-xs text-muted-foreground">Expiry (+6 months) and the earliest test date (+30 days) are filled in automatically.</p>
        </form>

        <form action={bookTest} className={box}>
          <input type="hidden" name="studentId" value={l.studentId} />
          <F label={`RTO test date${l.testEligibleFrom ? ` (${formatYmd(l.testEligibleFrom)} to ${formatYmd(l.llExpiresOn)})` : ""}`}>
            <Input name="testDate" type="date" required defaultValue={l.testDate ?? ""} min={l.testEligibleFrom ?? undefined} max={l.llExpiresOn ?? undefined} disabled={!hasLl} />
          </F>
          <F label="Test vehicle (defaults to the car they practised in)">
            <Select name="testVehicleId" defaultValue={defaultVehicle} disabled={!hasLl}>
              <option value="">Practice car</option>
              {d.vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.regNumber})
                </option>
              ))}
            </Select>
          </F>
          <Button type="submit" disabled={!hasLl}>
            {l.testDate ? "Rebook test" : "Book test"}
          </Button>
          {!hasLl ? <p className="w-full text-xs text-muted-foreground">Record the learner&apos;s licence first; the test window comes from its issue date.</p> : null}
        </form>

        <form action={recordTestResult} className={box}>
          <input type="hidden" name="studentId" value={l.studentId} />
          <F label={`Test result (${l.attempts} attempt${l.attempts === 1 ? "" : "s"} so far)`}>
            <Select name="result" defaultValue="pass">
              <option value="pass">Passed</option>
              <option value="fail">Failed</option>
            </Select>
          </F>
          <Button type="submit" disabled={l.stage !== "test_booked"}>
            Record result
          </Button>
          {l.stage !== "test_booked" ? <p className="w-full text-xs text-muted-foreground">Available once a test is booked.</p> : null}
        </form>

        <form action={issueDl} className={box}>
          <input type="hidden" name="studentId" value={l.studentId} />
          <F label="Driving licence number">
            <Input name="dlNumber" required defaultValue={l.dlNumber ?? ""} />
          </F>
          <Button type="submit" disabled={l.stage !== "test_passed" && l.stage !== "dl_issued"}>
            Mark DL issued
          </Button>
        </form>
      </Section>
    </div>
  )
}
