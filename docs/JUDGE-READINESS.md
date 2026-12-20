# DriveGuru judge readiness

**✓ Ready to present with the included demo data.** The production build ran locally with working office, instructor, learner and linked-parent sessions. Use the [4 min 40 s film](../output/DriveGuru-Demo-v2.mp4) for a repeatable presentation. A public launch with real learner records still needs the checks at the end of this guide.

The clearest demonstration is to ask what happens to Rohan when both his car and his instructor are unavailable. Show the three affected bookings, change the instructor, then open Rohan’s phone. His pickup details changed. His 7 am lesson stayed in place.

## Where to look in the film

| Time | Question from the brief | What the app does and what to show |
| --- | --- | --- |
| 0:00 | What can the office see? | The full dashboard opens on the fleet simulation, follows four vehicles and returns to the overview. |
| 0:15 | A car breaks down and an instructor calls in sick. Who can still drive? | The seed runs the breakdown planner for Car 7 before login. Routes shows the three turns moved to Car 6. In Schedule, Ganesh’s leave still needs attention. Reassign all gives Rahul the same 7:00, 7:45 and 8:30 times. Rohan receives both updates. The planner flags learners who cannot fit for rebooking. |
| 0:48 | Who uses DriveGuru? | One role-aware app. The office gets a desktop workspace. Learners and instructors get installable mobile layouts. A linked parent can view the learner’s progress and bills. |
| 0:52 | Can a nervous caller start with a trial? | Students → Enquiries tracks source, preferred course, licence status, pickup, time and follow-up. Jyothi’s trial leads into a prefilled enrolment. The office can attach ID, address proof and a photo, record an instructor preference and take an instalment. Learners accept terms by typing their name on the phone. Search opens a learner’s history. |
| 1:26 | Can different courses share one timetable? | Two-Wheeler costs ₹3,500 for ten 30-minute lessons. Car Learner costs ₹7,500 for twenty 45-minute lessons. Car + Licence costs ₹10,500 before tax and government charges. Refresher costs ₹700 per hour. Course setup holds theory, simulator, pickup and licence settings. |
| 1:34 | Can learners change plans? | Priya moves a lesson. Available times consider 6 am–8 pm school hours, shifts, leave, vehicle availability and instructor preference. The database rejects overlapping scheduled lessons for a car or instructor. In-app reminders cover the next day. A learner cancellation under three hours counts. Omkar’s extra lesson creates a ₹450 charge plus tax. |
| 1:52 | Where is my car? | Dawn has Car 1 checked out. Share GPS sends foreground fixes from her phone. Yasin sees his own pickup, approximate distance and ETA. A delayed signal removes the ETA. The normal office home page uses live assignments and positions. The optional simulator at `/admin?simulation=1` is separate. |
| 2:18 | How does the school know who drove? | The instructor can trigger an arrival message or arm a proximity alert. The learner scans the vehicle sticker, the server checks the assignment and the instructor confirms attendance. One learner drives at a time. The recorded start and end times feed the lesson and payroll. |
| 2:36 | Can another instructor pick up the lesson? | Dawn rates steering and hill starts. Yasin goes from five to six completed lessons, with fourteen remaining. Sam looks up Neha’s weak skills and previous notes at lesson twelve. |
| 2:57 | How can the parent and office tell whether a learner is ready? | A parent can follow progress. Timed road-sign and traffic-rule questions run on a phone. The office flags three consecutive qualifying practice results. |
| 3:08 | What happens before and after a driving test? | The licence panel tracks documents, the 30-day wait, six-month expiry, test date, practice vehicle, attempts and results. Failure offers extra lessons and rebooking. Passing triggers an in-app review request and next-course offer. Staff confirm the test car and book the follow-up. |
| 3:25 | What is costing money and who was driving? | Each vehicle has documents, service and fuel logs, due dates, breakdown history, expenses and fines. A fine uses a recorded driving window first. A timetable match without a recorded drive is only a lead. Unmatched fines stay visible. |
| 3:36 | Who has paid and who still owes? | Gouri’s phone invoice splits ₹10,500 school fee, ₹1,890 GST and ₹1,350 government fees. She paid half. The private ledger lists overdue and open balances with learner and invoice links. Office staff can issue other bills and inspect hours, rates, estimated instructor pay and payouts. |
| 3:52 | How is the school performing? | Reports covers today, the current week, this month and last month in India time. It shows billed versus collected, payment methods, course income, tax and government fees, first-attempt results, conversion by source, operating cost by vehicle and cost per completed lesson. |
| 4:15 | How can the owner see the numbers? | Share link creates a frozen read-only copy for seven days. Anyone with the link can see that summary, including vehicle data. Learner identities, individual dues, invoices and payroll stay in the office. Copy the link, prepare an email draft or print. Staff can also export a CSV. |
| 4:32 | What changed for the learners? | Rohan, Sidharth and Pranav kept all three original start times. |

## How to read the owner report

Page 5 asks for the school’s figures today, this week and this month, with sharing when needed. It does not specify a scheduled monthly email, recipient or delivery service. In **Admin → Reports**, choose **Last month** for a closed month, then **Share link**. **Draft email** opens the mail client. The office chooses who gets the link and sends it. A localhost link works only on that machine. Use a reachable HTTPS host for an external recipient.

[Printed owner sample](../output/pdf/DriveGuru-December-2026.pdf) · [CSV from that reporting period](../output/DriveGuru-December-2026.csv) · [English subtitles](../output/DriveGuru-Demo-v2.srt)

- December’s sample is month-to-date. ₹64,879 received comprises ₹51,550 in school fees, ₹9,279 GST and ₹4,050 government fees. Receipts can cover earlier invoices. This explains why receipts exceed ₹55,741 billed during December. Outstanding of ₹65,502 spans **all dates** at snapshot creation. School fees are before operating expenses.
- The payment mix reconciles to ₹24,183 cash, ₹4,248 card and ₹36,448 UPI. Partial receipts are allocated proportionally. Voided invoices are excluded. Avoid entering one vehicle cost twice as both a maintenance log and a separately approved receipt.
- Two of four first attempts passed. Two of twenty enquiries created in the period had converted. New results preserve the first attempt date across rebooking. Historical retakes without a reliable first date use the last known record. Check those dates before using old data for comparisons.
- After one lesson finished and another learner booked an extra, the office showed 165 lessons and ₹56,272 billed. The owner link still showed 164 and ₹55,741. Generating a new link captures updated figures. Legacy links without stored snapshots can recompute figures for their original period.
- Instructor pay uses logged driving minutes when present. The existing policy pays scheduled minutes when logs are absent and includes no-shows. Confirm this pay policy before issuing real payouts.

## Rehearse without overwriting a working database

Use Node 22 or later and pnpm 10. Stop any other Next process using this checkout before building. In a new terminal at the project root, run the following for an isolated local rehearsal. The temporary directory and key last for this demonstration. The seed deletes data in its target database, so keep the empty database URL and fresh directory together.

```sh
export DATABASE_URL=''
export PGLITE_DIR="$(mktemp -d)/driveguru"
export TZ=Asia/Kolkata
export SESSION_SECRET="$(openssl rand -hex 32)"
pnpm install --frozen-lockfile
pnpm db:seed
pnpm build
pnpm start --hostname 127.0.0.1 --port 3218
```

Open [the local login](http://localhost:3218/login) in separate browser profiles for each role. Use [the demo accounts](../README.md#demo-logins). For the family view use `ishaan.parent@driveguru.test` with the demo password. For a short live demonstration, use the office and Rohan first, then Dawn and Yasin. In Vehicles, print the sticker for the car checked out to Dawn from **this same database**. A QR code visible in the film belongs to the recording database. Real phones need a reachable secure origin and camera and location permission. Keep Dawn’s screen open during GPS sharing. Live map tiles and routing need network access.

For an existing checkout, restart Next after the dependency update. PGlite migrates on startup. For a managed Postgres deployment, back up the database, resolve any existing overlapping scheduled lessons, ensure the migration account can enable `btree_gist`, and run `pnpm db:migrate` before starting the updated app. Migrations 0005–0007 add report snapshots and first-attempt dates, persistent pickup invitations, and instructor and vehicle overlap constraints. Do not seed an existing school database.

## Evidence and remaining limits

- **Passed** · Next.js 16.4.6 production build and local production server, TypeScript, ESLint, 380 tests across 69 files, and zero reported advisories in the production dependency audit. Both an upgraded and a fresh temporary PGlite database accepted the migrations. The build logged a warning about an unrelated lockfile outside this repository.
- **Verified in Chromium** · Role-specific access, real generated QR scanned through a virtual camera, foreground position sent to the shared fleet view, motion through the lesson and rating flow, extra invoice and reschedule, office reassignment, repeated reminder runs and a signed-out report at desktop and phone widths. An invitation survived a server restart and Neha’s lesson advanced to thirteen. A signed-out CSV request returned 401, a learner request returned 403, an invalid link showed no report and another learner could not read Gouri’s invoice.
- **Verified media** · 4:40.21, 1,920 × 1,080, 24 fps, H.264 video, stereo AAC and selectable English captions. All audio and video decoded. The film combines real local screen recordings and stills with edited timing, original motion graphics, synthetic English narration and an original instrumental bed. GPS inputs and camera were simulated. The school’s demo data uses Kodungallur in Kerala, while the brief describes Pune. The seeded run includes one unplaced request, zero clashes and zero out-of-shift bookings.
- **Before using real records** · Verify signed-in home-screen installation, camera, GPS accuracy, stale signal and battery behaviour on actual iOS and Android devices. Location is foreground-only. The app needs a connection for live actions. Validate hosted Postgres concurrency, backup restoration, real school and tax details, private document storage and access, GPS retention and production secrets. Remove demo users. The test-date record names the practice car but does not reserve a time block in the teaching timetable.
- **Operations** · The office can send next-day reminders manually. For automatic delivery, configure a daily authenticated GET to `/api/cron/reminders` using the bearer token in `CRON_SECRET`. The production endpoint is disabled without that secret. Licence and vehicle due reminders need office follow-through. The notifications demonstrated are in-app. No public deployment, external messages, real payments or RTO submissions were made.
