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
  "pickupAddress": "Kizhakkedath House, Temple Road, Sringapuram P.O., Thrissur 680664", "priceInr": null,
  "pickup": { "lat": 10.2301, "lng": 76.1913 }, "stopStatus": "pending", "boardedAt": null, "driveStartedAt": null, "driveEndedAt": null, "droppedAt": null,
  "student": { "id": "uuid", "name": "Yasin", "phone": "98..." },
  "instructor": { "id": "uuid", "name": "Dawn", "phone": null },
  "vehicle": { "id": "uuid", "name": "Maruti Swift", "regNumber": "KL47D1100" },
  "note": { "overall": 4, "skills": { "steering": 4 }, "remarks": "..." }
}
```

`student`, `vehicle`, `note` and `pickup` are `null` when absent. `stopStatus` is the lesson's place on today's route: `pending | en_route | boarded | driving | driven | done | skipped` (see Routing below). Extra and refresher lessons carry `priceInr` (before GST) and an invoice is raised automatically.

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

**Car lessons with a pickup are route-aware.** Only times a route can take are offered: the next back-to-back turn of every route that date and shift on a running car with fewer than 4 riders (the return to school must still fit before the shift ends), plus the usual grid of start times for a new route when a spare running car exists that shift. Each such slot carries extra fields (existing fields are unchanged):

```json
{ "startsAt": "2026-12-21T04:15:00.000Z", "durationMinutes": 45, "instructorId": "uuid", "instructorName": "Sam", "vehicleId": "uuid",
  "route": { "id": "uuid", "car": "Car 2", "ridersBefore": 3 }, "label": "Car 2 · joins route of 3" }
{ "startsAt": "2026-12-21T05:00:00.000Z", "durationMinutes": 45, "instructorId": "uuid", "instructorName": "Dawn", "vehicleId": "uuid",
  "newRoute": true, "label": "Car 6 · new route" }
```
`route` is present when the time joins an existing route (its instructor drives the turn when free, otherwise the learner's own), `newRoute: true` when it starts a new route on the spare car in `vehicleId`. Scooter lessons and enrollments with no pickup keep the plain slot shape.

### POST `/api/lessons`
Roles: student (own enrollment), admin. Body `{ "enrollmentId"?: uuid, "startsAt": "2026-12-21T07:00", "instructorId"?: uuid, "vehicleId"?: uuid }`. Students may omit `enrollmentId` (uses the active one) and must pick a future time. Instructor, vehicle and pickup default from the enrollment.
`201 { lesson, invoiceId }`. `invoiceId` is non-null when the lesson is an extra or refresher lesson (course used up / pay per lesson). `409` on a conflict.

**Placement.** A car lesson with a pickup is placed on a route: if `startsAt` is a route's next turn it joins that route (`lesson.routeId`, `vehicleId`, and the route's planned instructor when free; several fitting routes: the one whose pickups are nearest the learner), otherwise it starts a new route on a spare running car (it shows `under_filled` until it has 3 learners). A scooter lesson is placed on a running scooter at the school (no route). When no route can take the time the answer is `409` with the next times that fit:
```json
{ "error": "No route can take a lesson at 8:00 am. Next times that fit: 9:15 am (Car 6 · joins route of 3).", "conflicts": [],
  "nextTimes": [ { "startsAt": "2026-12-21T03:45:00.000Z", "label": "9:15 am (Car 6 · joins route of 3)" } ] }
```
The same placement runs for the admin booking form, an enquiry's trial lesson and `PATCH` `move`.

### PATCH `/api/lessons/:id`
Body `{ "action": "move" | "cancel" | "complete" | "no_show", "startsAt"?: date, "instructorId"?: uuid, "vehicleId"?: uuid }`.

| Role | Allowed |
| --- | --- |
| student (own lessons) | `move` (needs `startsAt`), `cancel` |
| instructor (own lessons) | `complete`, `no_show` |
| admin | all |

Cancelling less than 3 hours before the start sets `lateCancel: true`; the lesson still counts against the course. Returns `{ lesson }`; `409` on a move conflict (or no route can take the new time, with `nextTimes` as above); `400` if the lesson is not `scheduled`.

A `move` places the lesson again (it may change route and car). `cancel`, `no_show` and a move off its route close the gap on a `planned` route: later turns move up by the turn's length, the learners and instructor whose time changed get a `lesson_moved` notification, and a route left with no learners becomes `cancelled`. Active routes are left alone.

### GET `/api/lessons?from=&to=`
Roles: student (own), instructor (own), admin (all). Default range: today for 30 days. `{ lessons: [Lesson] }` ordered by start time.

### GET `/api/students/:id/progress`
Roles: the student themself, any instructor, admin. Share the same payload with a parent.

```json
{
  "student": { "id": "uuid", "name": "Yasin" },
  "course": { "enrollmentId": "uuid", "name": "Car Learner", "vehicleType": "car", "status": "active" },
  "lessons": { "total": 20, "done": 6, "lateCancelled": 1, "noShows": 0, "scheduled": 3, "left": 13 },
  "driveMinutes": { "today": { "planned": 45, "actual": null }, "course": { "done": 270, "total": 900 } },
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
Roles: instructor, admin. Body `{ "description": "Clutch failed near Kottappuram" }`. Logs the breakdown, takes the vehicle out of service and re-plans what was planned on it (see "Routes belong to cars" below): a car's routes go whole to a spare running car, else the learners are split into other routes with a free seat; a scooter's classes go to a spare running scooter at the same time; whatever nothing can take gets `needsRebooking`. Learners, instructors and admins are notified. Lessons that are not on a route are moved one by one to another running vehicle of the same type. `201 { breakdownId, moved, unresolved }` (`unresolved` counts the lessons that need a new slot).

---

## Routing, car checkout and boarding

The school is in Kodungallur (Thrissur, Kerala) and serves pickups within 10 km (straight line). A **route** belongs to a car: its `routes` row is one car, one date and one shift (`morning` before 13:00, `evening` from 13:00), and `lessons.routeId` links each learner's drive turn to it. 3 or 4 learners share it. The planned instructor is only a suggestion: whoever scans the car's QR drives it. The car leaves the school and picks up every learner (nearest first), then the learners drive in turn while the others ride along (one at the wheel at a time, turns back to back in lesson start-time order unless the admin reordered them), then every learner is dropped at home (nearest first, starting from the last turn's pickup point) and the car returns to the school. Each lesson is one learner's turn (45 minutes in a car). Simulator, theory and two-wheeler lessons are never on a route, and neither are learners who come to the school (no pickup address). Fewer than 3 learners is an `under_filled` warning; more than 4 is an `over_capacity` error (instructor plus four seats). Full design: `docs/ROUTING.md`.

**QR codes.** Every car has a sticker that encodes `https://<host>/scan/v/<vehicleId>?s=<sig>`. The scan page reads `vehicleId` and `s` and sends them as `{ vehicleId, sig }` to checkout (instructor) or board (learner). `sig` is 16 characters; rotating the car's secret in the admin app kills old stickers (`403` "This QR code is not valid").

**Stop status.** `pending` -> `en_route` (the car is heading for this learner: the nearest waiting one once the car is out, the next after each pickup) -> `boarded` (picked up: the learner scans the QR) -> `driving` (turn starts) -> `driven` (turn ends; the lesson is completed here) -> `done` (dropped home). `skipped` for no-shows. Only one learner is `driving` per route at a time.

**Drive minutes.** Planned = the lesson's `durationMinutes`. Actual = `driveEndedAt - driveStartedAt` in whole minutes once the turn has ended. A finished turn more than 5 minutes short raises a `short_drive` warning. Instructor pay uses the actual minutes where logged, else the planned ones.

### Instructor

#### POST `/api/vehicles/checkout`
Roles: instructor. Body `{ "vehicleId": uuid, "sig": "string", "odometerKm"?: int }`. Takes the car out **and takes over the car's route for the current shift**: the route becomes `active`, its scheduled turns get you as their instructor, and the first open stop is marked `en_route`. `201 { assignment, warnings: string[], route: Route | null, message: string | null }` (`200` when you already have this car out). `route` has the same shape as an entry of `GET /api/route/today`; it is `null` (with a `message`) when the car has no route this shift. `warnings` lists expired papers (insurance, PUC, fitness); the checkout still goes ahead.
`assignment`: `{ id, vehicleId, instructorId, startedAt, endedAt: null, startOdometerKm, endOdometerKm: null }`.
Errors: `403` bad signature; `409` car is broken down or retired, the car is out with someone else, you already have another car out, or you have another lesson at the same time as one of the route's turns (`"You have another lesson at 07:30 that clashes with Car 1's route. Ask the office to re-plan."`; nothing is changed).

#### POST `/api/vehicles/checkin`
Roles: instructor. Body (optional) `{ "odometerKm"?: int }`. Closes your open assignment and raises the car's odometer. `{ assignment }`. `400` if the reading is below the start reading; `409` if no car is checked out. Unfinished stops stay as they are for the admin to deal with.

#### POST `/api/vehicles/position`
Roles: instructor. Body `{ "lat": number, "lng": number, "speedKmh"?: number, "heading"?: 0-360, "accuracyM"?: number, "recordedAt"?: date }`. Send every ~15 s (and on significant movement) while a car is out. `204`. `409` if no car is checked out. A `recordedAt` in the future is clamped to now.

#### GET `/api/route/today`
Roles: instructor. The route of **the car you have checked out**, for the current shift (`shift` in the answer). `routes` is empty and `message` says why when no car is checked out ("No car checked out. Scan the car's QR to see its route.") or the car has no route this shift. Each route also carries `routeId`, `status` (`planned | active | finished`) and `plannedInstructorId`; `instructor` is whoever has the car out (null if nobody does and no turn has an instructor), and `car` has `running` and `notRunningReason`.

```json
{
  "date": "2026-12-21T00:00:00.000Z", "shift": "morning", "message": null,
  "assignment": { "id": "uuid", "startedAt": "...", "vehicle": { "id": "uuid", "name": "Car 1 - Maruti Swift", "regNumber": "KL47D1100" } },
  "routes": [{
    "key": "<routeId>", "routeId": "uuid", "status": "active", "plannedInstructorId": "uuid", "date": "2026-12-21", "shift": "morning",
    "instructor": { "id": "uuid", "name": "Dawn", "phone": "..." },
    "car": { "id": "uuid", "name": "Car 1 - Maruti Swift", "regNumber": "KL47D1100", "type": "car", "source": "assignment | planned", "running": true, "notRunningReason": null },
    "position": { "lat": 10.23, "lng": 76.2, "recordedAt": "...", "speedKmh": 24, "heading": 90 },
    "returnLeg": { "distanceKm": 3.4, "durationMin": 9.1 },
    "departAt": "2026-12-21T01:20:00.000Z",
    "returnAt": "2026-12-21T07:15:00.000Z",
    "school": { "lat": 10.227, "lng": 76.196 },
    "stops": [{
      "lessonId": "uuid", "order": 1, "startsAt": "...", "endsAt": "...", "durationMinutes": 45, "kind": "course",
      "lessonStatus": "scheduled", "stopStatus": "en_route", "boardedAt": null, "driveStartedAt": null, "driveEndedAt": null, "droppedAt": null,
      "driveMinutes": { "planned": 45, "actual": null },
      "pickupOrder": 1, "dropOrder": 3,
      "learner": { "id": "uuid", "name": "Yasin Khan", "phone": "+91 ..." },
      "pickup": { "lat": 10.2301, "lng": 76.1913, "address": "..." },
      "pickupLeg": { "distanceKm": 1.8, "durationMin": 5.2 },
      "dropLeg": { "distanceKm": 2.1, "durationMin": 6.0 },
      "pickupEtaAt": "...", "driveTurnAt": "...", "etaAt": "...", "stopsAhead": 0
    }],
    "path": { "type": "LineString", "coordinates": [[76.196, 10.227], [76.1913, 10.2301]] },
    "estimated": false,
    "warnings": [{ "kind": "tight_gap", "level": "warning", "lessonId": "uuid", "message": "..." }]
  }]
}
```
`stops` are in turn order. `pickupOrder` / `dropOrder` are each learner's place (1-based) in the pickup and drop sequences. `pickupLeg` is the drive to the learner's home from the previous pickup (the school for the first) and `dropLeg` the drive to their home from the previous drop (the last turn's pickup point for the first); both are `null` for a stop with no pin, as is `returnLeg` (last drop to school) for a route with no pins. `departAt` is when the car must leave the school: the first turn's start minus every pickup leg. `returnAt` is when it is due back: the last turn's end plus every drop leg and `returnLeg`. Both are `null` for a route with no stops. `path` is the road line school -> pickups -> drops -> school (`null` if there is nothing to draw); `estimated: true` means no routing service answered and the times are a straight-line estimate. `car.source` is `assignment` when the car is out with the instructor, otherwise `planned` (the car on the lessons). `pickupEtaAt` is when the car reaches that learner's home (`null` once they are in the car); `driveTurnAt` is when their turn starts (their booked start, pushed back by pickups or turns running late); `etaAt` is the next of the two; `stopsAhead` counts learners ahead in turn order who are not home yet. Learners driving or already driven have no ETA. Before the car is out its position is taken to be the school and it leaves at `departAt`. `level` is `error` for `over_capacity` and `warning` otherwise. Warning kinds: `tight_gap` (the car would have to leave the school before the shift opens: morning 06:00, evening 13:00), `late_return` (back at the school after the shift ends: 13:00 / 20:00), `under_filled` (fewer than 3 learners), `over_capacity` (more than 4), `short_drive` (a finished turn more than 5 minutes short of the lesson), `no_pickup_point`, `vehicle_type_mismatch`, `vehicle_double_booked`, `outside_area`, `planned_instructor_on_leave` (the route's planned instructor is on leave that date; the admin picks another free instructor on the route card, anyone who scans the car still takes the route), `vehicle_not_running` (error: the route's car is broken down, in service, retired or has expired insurance, PUC or fitness; the admin re-plans it, see below). `position` is `null` when no car is out.

#### POST `/api/lessons/:id/drive/start`
Roles: instructor (own lesson). No body. The learner takes the wheel: `boarded` -> `driving`, `driveStartedAt` is set. Returns `{ lesson }`. Calling it again while the learner is driving is harmless.
Errors: `404` not your lesson; `409` the learner is not in the car yet ("The learner is not in the car yet. They scan the car QR to board first."), they already had their turn, or another learner on the route is at the wheel (`"<name> is at the wheel. End their turn first."`).

#### POST `/api/lessons/:id/drive/end`
Roles: instructor (own lesson). No body. The turn ends: `driving` -> `driven`, `driveEndedAt` is set and the lesson is marked `completed` through the same path as `PATCH` `complete` (it counts against the course here, not at the drop). Returns `{ lesson, driveMinutes: { planned, actual } }`. `409` if the learner is not driving or the turn already ended. Send the notes afterwards with `POST /api/lessons/:id/notes`.

#### POST `/api/lessons/:id/drop`
Roles: instructor (own lesson). No body. The learner is dropped at home: `driven` -> `done`, `droppedAt` is set. Returns `{ lesson }`. `409` if the learner has not finished their drive (`"End the learner's drive before dropping them."` while driving).

### Student

#### POST `/api/lessons/board`
Roles: student. Body `{ "vehicleId": uuid, "sig": "string" }`. The learner scanned the car's QR. The server finds the instructor who has that car out and the learner's scheduled lesson on that car (its route) that starts between 30 minutes ago and 60 minutes from now; the stop becomes `boarded`, `boardedAt` is set and the lesson's vehicle is set to the scanned car. Returns `{ lesson }`.
Errors: `403` bad signature; `409` `"This isn't your car. Yours today is Car 1 - Maruti Swift (KL47D1100)."` when the car is not the learner's, `"You have no lesson due right now."`, or the lesson is already finished.

#### GET `/api/route/me`
Roles: student. The learner's next road lesson today and where the car is.

```json
{
  "lesson": { "...": "Lesson object" },
  "car": { "name": "Car 1 - Maruti Swift", "reg": "KL47D1100", "position": { "lat": 10.23, "lng": 76.2, "heading": 90 }, "updatedAt": "..." },
  "plannedCar": { "name": "Car 1 - Maruti Swift", "reg": "KL47D1100" },
  "instructor": { "id": "uuid", "name": "Dawn", "phone": "..." },
  "path": { "type": "LineString", "coordinates": [[76.2, 10.23], [76.1913, 10.2301]] },
  "myStop": 2, "stopsAhead": 1,
  "pickupEtaAt": "...", "driveTurnAt": "...", "etaAt": "...", "status": "en_route",
  "driveMinutes": { "today": { "planned": 45, "actual": null }, "course": { "done": 270, "total": 900 } }
}
```
`car` is `null` until the instructor has the car out; `car.position` is `null` before the first GPS fix. `plannedCar` is the car on the lesson. `path` is the road from the car to this learner only (other learners' pickups are never shared) and is `null` without a car position. `pickupEtaAt` is when the car reaches the learner's home (`null` once they are in the car) and `driveTurnAt` is when their turn at the wheel starts; `etaAt` is the next of the two and neither lies before it can happen (a turn never starts before its booked start). `driveMinutes.today` is the booked and logged drive minutes of today (`actual` is `null` until a turn has ended) and `driveMinutes.course` is minutes done and in total (`total` is `null` for pay-as-you-go courses). The route stays visible after the drive until the learner is dropped home (`status: "driven"`). When there is nothing to show today the answer is `{ "lesson": null }`. Poll every 10 to 15 s while the learner waits.

### Routes belong to cars; rerouting

- **Running vehicle.** `isRunning(vehicle, date)` (`src/server/routing/running.ts`): status `available` and insurance, PUC and fitness not expired on `date`. Everything else (breakdown, in service, retired, expired papers) is not running and is never offered where a vehicle is picked (route car, booking forms, schedule). Booking a lesson on such a vehicle is refused as `vehicle_unavailable`.
- **Rerouting.** `rerouteVehicle(vehicleId, from)` (`src/server/routing/reroute.ts`, pure planner `planReroute` in `reroute-plan.ts`) runs when a vehicle is reported broken (`POST /api/vehicles/:id/breakdown`), when an admin saves a vehicle that is no longer running (status or papers), from the schedule's "Move lessons", and from the "Re-plan" button on `/admin/routes`.
  - **Car:** each planned route of the car from `from` on goes whole (same times, same planned instructor) to a spare running car (type car, no route that date and shift, not checked out, free at those times; the planned instructor's usual car first, else the lowest odometer). With no spare, each learner's turn is placed after the last turn of another route of that date and shift that has a free seat (fewer than 4 learners, its car running, nearest pickups first), with that route's instructor, if the car and instructor are free, the learner has no other lesson then, the car leaves after the shift opens and is back before it ends. Anything left gets `needsRebooking = true`, no route and no vehicle. The original route becomes `cancelled`.
  - **Scooter:** a scooter's classes (no route, the learner comes to the school) move to a spare running scooter free at the same time, same instructor and time; otherwise `needsRebooking`.
  - **Active route** on the broken car: left alone (learners on board are the admin's to handle); the admin is told.
  - **Notifications** (`notifications`): each moved learner "Your car today is now Car 4 - KL47D1211, pickup ~07:05" (scooter: "Your scooter class is now on Scooter 2 - ..."), each learner who needs a slot "Your lesson needs a new slot", the planned instructor of a moved route and the instructor of every route that gained learners, and the admins (a summary).
- **Lesson fields.** `lessons.routeId`, `lessons.movedFromRouteId` (the cancelled route it came off, for the "Moved" list) and `lessons.needsRebooking`. The Lesson object does not expose them yet; admins see them on `/admin/routes` ("Needs a new slot", "Moved").

### Admin

#### GET `/api/admin/fleet/live`
Roles: admin. Every car that is checked out, with the latest GPS fix, a short trail (oldest first, up to 30 fixes) and the stop it is on. The admin map polls it every 10 s.
`{ at, fleet: [{ assignmentId, startedAt, vehicle: { id, name, regNumber }, instructor: { id, name, phone }, position: { lat, lng, speedKmh, heading, accuracyM, recordedAt } | null, trail: [{ lat, lng }], currentStop: { lessonId, learner, stopStatus, startsAt, pickupAddress } | null }] }`.

---

## Cron

### GET `/api/cron/reminders`
No session. When `CRON_SECRET` is set, send `Authorization: Bearer <CRON_SECRET>`. Sends a `lesson_reminder` notification for every scheduled lesson tomorrow that has not been reminded yet. `{ sent: 12 }`. Schedule it once a day in the evening.
