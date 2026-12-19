# DriveGuru JSON API

For the student PWA (Yasin) and the instructor PWA (Dawn). All endpoints are same-origin route handlers under `/api`.

## Conventions

- **Auth:** the `driveguru_session` cookie set by `/login`. Call with `fetch(url, { credentials: "same-origin" })`. Without a valid session the app proxy redirects to `/login` (HTML) before the handler can answer 401; a signed-in user with the wrong role gets `403`.
- **Bodies:** JSON, `Content-Type: application/json`.
- **Dates:** responses use ISO strings. Request dates accept `YYYY-MM-DD`, `YYYY-MM-DDTHH:mm` (school local time) or a full ISO string with offset. School hours are 06:00 to 20:00 on a 15 minute grid.
- **Errors:** `{ "error": "message", ...extra }` with status `400` (bad input, `issues: string[]`), `403`, `404` (also used for "not yours"), `409` (scheduling conflict), `413`.
- **Scheduling conflicts (`409`):** `{ "error": "The instructor already has a lesson then.", "conflicts": [{ "kind": "instructor_busy", "message": "..." }] }`. Kinds: `outside_hours`, `outside_shift`, `instructor_on_leave`, `instructor_busy`, `vehicle_busy`, `vehicle_unavailable`.

### Lesson object

```json
{
  "id": "uuid", "enrollmentId": "uuid", "startsAt": "2026-12-21T01:30:00.000Z", "endsAt": "...", "durationMinutes": 45,
  "kind": "course | extra | refresher | trial | simulator | theory | test_day",
  "status": "scheduled | completed | cancelled | no_show", "lateCancel": false,
  "pickupAddress": "12 MG Road", "priceInr": null,
  "student": { "id": "uuid", "name": "Yasin", "phone": "98..." },
  "instructor": { "id": "uuid", "name": "Dawn", "phone": null },
  "vehicle": { "id": "uuid", "name": "Maruti Swift", "regNumber": "KA01CD5678" },
  "note": { "overall": 4, "skills": { "steering": 4 }, "remarks": "..." }
}
```

`student`, `vehicle` and `note` are `null` when absent. Extra and refresher lessons carry `priceInr` (before GST) and an invoice is raised automatically.

---

## Everyone

### GET `/api/me`
Roles: any. Returns `{ id, name, email, role, phone, gender, address, dateOfBirth, shift, guardian? }` (`guardian: { name, phone, email }` for students).

### GET `/api/notifications`
Roles: any. Latest 50 for the user. `{ unread: 3, notifications: [{ id, kind, title, body, href, readAt, createdAt }] }`.

### POST `/api/notifications/:id/read`
Roles: any (own only). `{ notification: { id, readAt } }`.

### POST `/api/notifications/read-all`
Roles: any. `{ marked: 4 }`.

---

## Student

### GET `/api/enrollments/me`
`{ enrollment, enrollments }`. `enrollment` is the active one (or `null`):
`{ id, status, course: { id, name, vehicleType, lessonCount, lessonMinutes, priceInr, extraLessonPriceInr, includesPickup, includesTheory, includesLicence }, instructor: { id, name } | null, vehicle: { id, name, regNumber } | null, pickupAddress, preferredTime, wantsFemaleInstructor, signedName, signedAt, needsSignature }`.

### POST `/api/enrollments/:id/sign`
Body `{ "signedName": "Yasin Khan" }` (2 to 120 chars). Own enrollment only. Returns `{ enrollment: { id, signedName, signedAt } }`.

### GET `/api/availability?date=YYYY-MM-DD[&enrollmentId=uuid]`
Roles: student, admin. Students get slots for their own (active) enrollment: lesson length from the course, their instructor and vehicle first, female-instructor preference honoured, past times hidden. Admin passes `enrollmentId`, or `vehicleType=car|two_wheeler` (optional `wantsFemaleInstructor=true`).

```json
{ "date": "2026-12-21", "slots": [
  { "startsAt": "2026-12-21T01:30:00.000Z", "durationMinutes": 45, "instructorId": "uuid", "instructorName": "Dawn", "vehicleId": "uuid" } ] }
```
One entry per start time and free instructor. Book by sending a slot's `startsAt`, `instructorId`, `vehicleId` to `POST /api/lessons`.

### POST `/api/lessons`
Roles: student (own enrollment), admin. Body `{ "enrollmentId"?: uuid, "startsAt": "2026-12-21T07:00", "instructorId"?: uuid, "vehicleId"?: uuid }`. Students may omit `enrollmentId` (uses the active one) and must pick a future time. Instructor, vehicle and pickup default from the enrollment.
`201 { lesson, invoiceId }`. `invoiceId` is non-null when the lesson is an extra or refresher lesson (course used up / pay per lesson). `409` on a conflict.

### PATCH `/api/lessons/:id`
Body `{ "action": "move" | "cancel" | "complete" | "no_show", "startsAt"?: date, "instructorId"?: uuid, "vehicleId"?: uuid }`.

| Role | Allowed |
| --- | --- |
| student (own lessons) | `move` (needs `startsAt`), `cancel` |
| instructor (own lessons) | `complete`, `no_show` |
| admin | all |

Cancelling less than 3 hours before the start sets `lateCancel: true`; the lesson still counts against the course. Returns `{ lesson }`; `409` on a move conflict; `400` if the lesson is not `scheduled`.

### GET `/api/lessons?from=&to=`
Roles: student (own), instructor (own), admin (all). Default range: today for 30 days. `{ lessons: [Lesson] }` ordered by start time.

### GET `/api/students/:id/progress`
Roles: the student themself, any instructor, admin. Share the same payload with a parent.

```json
{
  "student": { "id": "uuid", "name": "Yasin" },
  "course": { "enrollmentId": "uuid", "name": "Car Learner", "vehicleType": "car", "status": "active" },
  "lessons": { "total": 20, "done": 6, "lateCancelled": 1, "noShows": 0, "scheduled": 3, "left": 13 },
  "skills": [{ "skill": "steering", "average": 3.5, "latest": 4, "samples": 4 }],
  "recentNotes": [{ "lessonId": "uuid", "at": "...", "instructor": "Dawn", "overall": 4, "skills": { "steering": 4 }, "remarks": "..." }],
  "practiceTests": { "passMarkPct": 60, "streakNeeded": 3, "readyForTest": false,
    "history": [{ "id": "uuid", "score": 17, "total": 20, "takenAt": "...", "passed": true }] },
  "licence": { "stage": "ll_issued", "llNumber": "...", "llIssuedOn": "2026-11-01", "llExpiresOn": "2027-05-01", "testEligibleFrom": "2026-12-01", "testDate": null, "attempts": 0 }
}
```
`lessons.left` is `null` for pay-per-lesson courses (Refresher); late cancels and no-shows count as used. `licence` is `null` until a case exists. Skill keys: `steering, clutch_control, braking, gear_change, hill_start, reverse_parking, parallel_parking, traffic_signals, lane_discipline, highway, balance`.

### GET `/api/practice-tests`
`{ scheduled: [{ id, scheduledFor }], readyForTest: boolean, tests: [{ id, score, total, takenAt, passed }] }`, tests newest first. `scheduled` = practice tests the school booked that are not taken yet (show these to the learner). Ready = the last 3 tests all score at least 60%.

### POST `/api/practice-tests`
Body `{ "score": 17, "total": 20 }`. `201 { test, readyForTest }`. Also marks the earliest scheduled practice test as done.

### GET `/api/documents`
`{ documents: [{ id, type, fileName, verified, uploadedAt }] }`. Add `?withData=1` to include each file as `dataUrl`.

### POST `/api/documents`
Body `{ "type": "id_proof" | "address_proof" | "photo" | "learner_licence" | "medical_certificate" | "other", "fileName": "aadhaar.jpg", "dataUrl": "data:image/jpeg;base64,..." }`. Max 2 MB decoded (`413` above). `201 { document }`.

---

## Instructor

### GET `/api/instructor/today`
Today's lessons for the signed-in instructor, earliest first. Each item is a Lesson plus `progress: { total, done, left }` (late cancels count as done) and `lastNote: { at, overall, remarks } | null` (the learner's previous lesson note). `student.phone` and `pickupAddress` are included.
`{ date, lessons: [Lesson & { progress, lastNote }] }`.

### POST `/api/lessons/:id/notes`
Roles: instructor (own lesson), admin. Body:
```json
{ "skills": { "steering": 4, "braking": 3 }, "overall": 4, "remarks": "Good hill starts." }
```
Ratings are integers 1 to 5; send only the skills practised. Upserts the note (call again to edit) and marks a scheduled lesson `completed`. Returns `{ note, lesson: { id, status } }`.

### PATCH `/api/lessons/:id`
See above: `{ "action": "complete" }` or `{ "action": "no_show" }`.

### POST `/api/vehicles/:id/breakdown`
Roles: instructor, admin. Body `{ "description": "Clutch failed near Silk Board" }`. Logs the breakdown, takes the vehicle out of service and moves upcoming lessons to another available vehicle of the same type, telling affected learners. `201 { breakdownId, moved, unresolved }`.

---

## Cron

### GET `/api/cron/reminders`
No session. When `CRON_SECRET` is set, send `Authorization: Bearer <CRON_SECRET>`. Sends a `lesson_reminder` notification for every scheduled lesson tomorrow that has not been reminded yet. `{ sent: 12 }`. Schedule it once a day in the evening.
