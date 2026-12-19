# Parked features

Features taken out of a page during the admin redesign that the problem statement still needs. They get a new home before we finish.

| Feature | Taken from | Why it is still needed (problem statement) |
|---|---|---|
| Licence editing: LL number and date, 30-day wait, 6-month expiry, book test, test-day car, pass/fail, DL | Student page | "From learner's licence to test day" |
| Send licence expiry / test-eligible alerts | Students list | "No licence should run out unnoticed" |
| Licence stage counts and filter by stage | Old /admin/licence | "See where every learner stands, from documents collected to test passed" |
| Ad-hoc "New invoice" (licence services etc.) | Student page | "Money comes from course fees, extra lessons, licence services…" (extra lessons and refresher already auto-invoice) |
| All-invoices list with billed / collected / outstanding totals | Old /admin/billing | "How much did we earn, from where, and who still owes us?" (partly covered by reports and "Has dues") |
| Payroll table for all instructors | Old /admin/payroll | "Instructors should be paid for the hours they taught" (per-instructor pay still works) |
| Skill progress view (per-skill averages, weakest skills) | Student page | "Any instructor should see a learner's progress at a glance" (instructor/student apps get it from `GET /api/students/[id]/progress`; each lesson report still opens in a popup) |
| Practice test history and "ready for test" flag | Student page | "The school should know who is ready for the real test" |
