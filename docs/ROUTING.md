# Routing, car checkout and boarding

How DriveGuru plans the day's pickups, tracks the car live and links a learner to a car and an instructor by QR. Owner: Labeeb (shared code + admin). The instructor PWA (Dawn) and student PWA (Yasin) build their screens on the APIs below.

## Decisions

| Topic | Decision |
|---|---|
| School | Kodungallur, Thrissur, Kerala. `SCHOOL = { lat: 10.2270, lng: 76.1960, radiusKm: 10 }` in `src/server/geo/school.ts` |
| Service area | Straight-line (haversine) distance from the school ≤ 10 km. Outside = refused on enquiry/student create unless the admin ticks "Allow outside service area" |
| Map | MapLibre GL JS. Style: Mapbox Streets when `NEXT_PUBLIC_MAPBOX_TOKEN` is set, else OpenFreeMap (`https://tiles.openfreemap.org/styles/liberty`, no key) |
| Road routing | Mapbox Directions when `MAPBOX_TOKEN` is set, else public OSRM (`https://router.project-osrm.org`). If both fail: haversine × 1.4 at 25 km/h, flagged `estimated: true`. Results cached in memory by coordinate key |
| Stop order | Lesson start time. Admin may override with `lessons.route_order`. No automatic re-ordering |
| Lesson shape | Pick up at the learner's pickup point → lesson → drop back at the same point → drive to the next pickup |
| Route loop | Every route starts and ends at the school: school → pickup 1 → … → last drop → back to school. The car leaves in time to reach the first pickup and is due back after the last drop. Path, legs, ETA and warnings all include both school legs |
| Route size | A route carries at least 3 learners, ideally 4 or more (`MIN_STOPS = 3`). Fewer than 3 raises an `under_filled` warning on the admin route card. Demo data: every seeded route (past, today, future) has 3–6 learners |
| Phone screens | Instructor and student screens are built by their owners from this doc |

## Data model (one migration)

- `users`: `home_lat`, `home_lng` (double precision, nullable).
- `leads`, `enrollments`, `lessons`: `pickup_lat`, `pickup_lng` (double precision, nullable). The lesson copies the enrollment's point when booked.
- `leads`, `enrollments`: `outside_area_override boolean default false`.
- `lessons`: `route_order integer` (nullable admin override), `stop_status` enum `pending | en_route | boarded | done | skipped` default `pending`, `boarded_at`, `dropped_at` timestamptz.
- `vehicles`: `qr_secret text not null` (random 32 bytes hex, generated on create; seed fills it).
- New `vehicle_assignments`: `id, vehicle_id, instructor_id, started_at, ended_at null, start_odometer_km, end_odometer_km`. Partial unique indexes: one open row (`ended_at is null`) per vehicle and per instructor.
- New `vehicle_positions`: `id, assignment_id, vehicle_id, lat, lng, speed_kmh null, heading null, accuracy_m null, recorded_at`. Index `(vehicle_id, recorded_at desc)`.

## Core logic (pure, unit-tested) — `src/server/geo/` and `src/server/routing/`

- `haversineKm(a, b)`, `isInServiceArea(point)` → `{ ok, distanceKm }`.
- `shiftOf(date)` → `morning` (< 13:00) | `evening`.
- `buildRoute(lessons)` → stops for one instructor, one date, one shift: road lessons only (not `simulator`/`theory`), with a pickup point, status not `cancelled`; sorted by `route_order ?? starts_at`.
- `routeWarnings(stops, legs)` → `tight_gap` (previous lesson end + drive to next pickup > next start), `no_pickup_point`, `vehicle_type_mismatch` (lesson course type ≠ car type), `vehicle_double_booked` (same car on two routes in overlapping time), `outside_area`.
- `etaForStop(route, position, now, legs)` → for each remaining stop: expected arrival = now + drive from the car to its current target + for every stop ahead (remaining lesson time + drop/next-pickup drive). If the car is still before a stop's booked time, ETA = max(computed, booked start). Also `stopsAhead` count.
- `stopStatus` transitions: `pending → en_route` (when the previous stop becomes `done`, or the first stop when the shift starts), `en_route → boarded` (scan), `boarded → done` (instructor ends lesson; also sets `lessons.status = completed` through the existing completion path), `pending|en_route → skipped` (no-show / cancel).
- QR: payload is the URL `/scan/v/<vehicleId>?s=<sig>` where `sig = base64url(HMAC-SHA256(SESSION_SECRET, vehicleId + qr_secret))` truncated to 16 chars. `verifyVehicleQr(vehicleId, sig)` constant-time compare. Rotating `qr_secret` kills old stickers.

## Flow

1. **Checkout.** Instructor scans the car QR → `POST /api/vehicles/checkout`. Refused when: car status is `breakdown`/`retired`, the car has an open assignment with someone else, or the instructor already has another open car. Warns (still allowed) on expired papers. The first stop of each of today's routes for this instructor becomes `en_route`.
2. **Route ↔ car.** A route's car = the car in the instructor's open assignment that overlaps the shift; otherwise the `vehicle_id` planned on its lessons. Admin sees both and the warnings.
3. **Live position.** While an assignment is open the instructor app sends `POST /api/vehicles/position` every ~15 s (and on significant movement).
4. **Learner waits.** `GET /api/route/me` gives the learner's map: car position, path, their stop number, stops ahead, ETA.
5. **Boarding.** Learner scans the car QR → `POST /api/lessons/board`. Server resolves the car's open assignment → instructor → this learner's lesson on that instructor's route whose start is within −30 / +60 min of now and status `scheduled`. Sets `stop_status = boarded`, `boarded_at`, and the lesson's `vehicle_id` to the scanned car (and `instructor_id` if it was reassigned). Wrong car → 409 `"This isn't your car. Yours today is <name> (<reg>)."`.
6. **Drop.** Instructor `POST /api/lessons/:id/drop` → `stop_status = done`, `dropped_at`, lesson `completed`; the next stop goes `en_route`. Notes go through the existing `POST /api/lessons/:id/notes`.
7. **Check-in.** `POST /api/vehicles/checkin` (scan again or button) closes the assignment with an odometer reading; updates `vehicles.odometer_km`. Unfinished stops stay as they are for the admin to deal with.

## APIs (documented in `docs/API.md`)

| Method | Path | Who | Body / result |
|---|---|---|---|
| POST | `/api/vehicles/checkout` | instructor | `{ vehicleId, sig, odometerKm? }` → `{ assignment, warnings[] }` |
| POST | `/api/vehicles/checkin` | instructor | `{ odometerKm? }` → `{ assignment }` |
| POST | `/api/vehicles/position` | instructor | `{ lat, lng, speedKmh?, heading?, accuracyM?, recordedAt? }` → 204. 409 if no open assignment |
| GET | `/api/route/today` | instructor | today's routes for me: stops (learner name, phone, pickup point, time, stop status), path GeoJSON, legs, warnings |
| POST | `/api/lessons/:id/drop` | instructor | → lesson |
| GET | `/api/route/me` | student | `{ lesson, car: { name, reg, position, updatedAt } \| null, instructor, path, myStop, stopsAhead, etaAt, status }` or `{ lesson: null }` |
| POST | `/api/lessons/board` | student | `{ vehicleId, sig }` → lesson |
| GET | `/api/admin/fleet/live` | admin | every open assignment with latest position (polled every 10 s by the admin map) |

## Admin

- **Pickup point picker** (`<PointPicker>`): map with the 10 km circle and the school pin, on the learner form, enquiry form and convert form. Click/drag sets lat/lng; shows distance and an "outside service area" warning with the override checkbox.
- **`/admin/routes?date=`**: one card per route (instructor · shift · car), map with numbered stops coloured by status and the road path, list of stops with times and warnings, up/down buttons that set `route_order`, a select to change the planned car for the route.
- **Live fleet map** on `/admin/routes` (today): each checked-out car's last position, who is driving, current stop. Polls `/api/admin/fleet/live`.
- **Vehicle page**: "Print QR" (printable sticker with name, reg and QR), "Rotate QR secret", and the checkout history (`vehicle_assignments`).
- Nav item "Routes".

## Demo data (seed)

School renamed to "FirstGear Driving School, Kodungallur". Every Pune area becomes a locality inside the radius, with points jittered ±300 m around the centre and checked ≤ 10 km by the seed itself (it throws otherwise):

| Locality | Lat, Lng (approx.) | PIN |
|---|---|---|
| Kodungallur town | 10.2252, 76.1948 | 680664 |
| Sringapuram | 10.2300, 76.1900 | 680664 |
| Lokamaleswaram | 10.2330, 76.2010 | 680664 |
| Kottappuram | 10.2080, 76.2150 | 680667 |
| Methala | 10.2050, 76.2010 | 680669 |
| Pullut | 10.2440, 76.2150 | 680663 |
| Edavilangu | 10.2450, 76.1720 | 680671 |
| Eriyad | 10.2000, 76.1600 | 680666 |
| Azhikode | 10.1870, 76.1650 | 680666 |
| Moothakunnam | 10.1760, 76.2080 | 683516 |
| Vellangallur | 10.2950, 76.2130 | 680662 |
| Puthenchira | 10.2700, 76.2450 | 680682 |
| Mathilakam | 10.2920, 76.1650 | 680685 |
| Mala | 10.2400, 76.2700 | 680732 |

Two new enquiries sit outside the area (Irinjalakuda ~13 km, Chalakudy ~16 km) to show the refusal. Kerala names, `KL-47` registrations (Kodungallur RTO). Today's lessons are spread so that each instructor's route is a believable loop; two instructors have open checkouts with a few recent positions along their path, one learner is `boarded`, a few stops are `done`.

## Shared-car routes and daily drive minutes (supersedes the one-learner-at-a-time lesson shape above)

Problem statement: car lessons are 45 min, scooter lessons 30 min, 6 AM–8 PM, never two lessons with the same instructor or car at the same time. Every learner on a route must get their full lesson time at the wheel each day: their **daily drive minutes**.

- **Shape.** School → pick up every learner on the route → driving turns, one learner at the wheel at a time, the others ride along → drop every learner home → back to school. Each lesson row is one learner's drive turn (`starts_at`, `duration_minutes` = 45 car / 30 scooter); turns are back to back, so no instructor/car overlap.
- **Size.** 3–4 learners (`MIN_STOPS = 3`, `MAX_RIDERS = 4`: instructor + 4 seats). More than 4 is `over_capacity` (error-level warning). Two-wheeler lessons never form routes (a scooter carries no passengers): learners come to the school.
- **Order.** Turns follow lesson start time (admin `route_order` still overrides). Pickups and drops are ordered nearest-neighbour from the school / from the last turn's end point respectively. `departAt` = first turn start − all pickup legs; `returnAt` = last turn end + all drop legs + last drop → school.
- **Stop status per learner:** `pending → en_route → boarded (picked up) → driving → driven → done (dropped)`, plus `skipped`. `boarded_at`, new `drive_started_at`, `drive_ended_at`, `dropped_at`.
- **Drive minutes.** Actual = `drive_ended_at − drive_started_at` (whole minutes); planned = `duration_minutes`. `short_drive` warning when a finished turn's actual < planned − 5 min. A lesson counts against the course as today (completion happens at drive end, not at drop).
- **APIs.** Instructor: `POST /api/lessons/:id/drive/start`, `POST /api/lessons/:id/drive/end` (one learner driving per route at a time: 409 otherwise); `POST /api/lessons/:id/drop` now requires `driven`. Student: `/api/route/me` adds `pickupEtaAt`, `driveTurnAt`, `driveMinutes: { today: { planned, actual }, course: { done, total } }`; `GET /api/students/:id/progress` adds the same `driveMinutes`.
- **Admin.** Route card shows the three phases (pickups, turns, drops) with each learner's drive minutes (planned / actual) and the warnings. Student profile shows course drive minutes. Payroll hours = sum of actual drive minutes where logged, else planned.
- **Seed.** Every car route has 3–4 learners with back-to-back 45-min turns; past turns have actual drive times (mostly 43–47 min, one or two short ones to show `short_drive`); today one route mid-way: two learners `driven`, one `driving`, one `boarded`.

## Routes belong to cars; QR checkout picks the route; rerouting (supersedes "Route ↔ car" above)

- **A route is the car's, not the instructor's.** New table `routes`: `id, date (YYYY-MM-DD), shift, vehicle_id, planned_instructor_id null, status (planned | active | finished | cancelled), created_at`; unique `(vehicle_id, date, shift)`. `lessons.route_id` (nullable) links each drive turn to its route. Routes only use running cars of type `car`.
- **Running car** = status `available` and insurance, PUC and fitness not expired. Anything else (`breakdown`, `in_service`, `retired`, expired papers) is **not running**.
- **QR checkout = taking the car's route.** The instructor gets in, scans the car's QR: checkout opens the assignment and returns the car's route for the current shift (today, `shiftOf(now)`). The route becomes `active`; its lessons' `instructor_id` becomes the scanning instructor (refused with 409 if that would clash with another lesson of theirs). `GET /api/route/today` returns the route of the car I have checked out (empty with a message if the car has no route this shift). The planned instructor is only a suggestion; if they are on leave, whoever scans the car drives it.
- **Rerouting when a car stops running** (breakdown report, status change, papers expiring) — `rerouteVehicle(vehicleId, from)` in `src/server/routing/reroute.ts`, pure planner + a DB-applying wrapper, run automatically on those events and from a "Re-plan" button on `/admin/routes`:
  1. For every not-finished route of that car from now on: move the whole route to a **spare running car** (type car, no route that date+shift, not checked out by someone else). Prefer the same planned instructor's usual car, else lowest odometer.
  2. No spare car: **split** the learners into other routes of the same date+shift that have free seats (< 4), placing each turn where it fits (after the route's last turn, return before shift end, depart after shift open, no instructor/car clash). Prefer the route whose pickups are nearest.
  3. Still left over: the lesson is unrouted with `needs_rebooking` and shows on `/admin/routes` under "Needs a new slot"; admin and learner are notified.
  4. The original route becomes `cancelled`. Every moved learner gets a notification ("Your car today is now Car 4 – KL47D1211, pickup ~7:05"); the instructor of every changed route too.
  A route that is already `active` on a car that breaks down mid-route: the learners still on board are handled by admin (warning), not moved automatically.
- **Admin `/admin/routes`.** Planned-car select lists running cars only. A route whose car is not running shows an error-level `vehicle_not_running` warning with a "Re-plan" button. Cancelled routes collapse into a "Moved" list showing where each learner went.
- **Turns are back to back.** Within a route each turn starts when the previous one ends (no gaps); seed asserts it.

### Scooters (added)

- Scooter classes (two-wheeler, 30 min, the learner comes to the school, no pickups and no route row) show on `/admin/routes` under "Scooter classes at school", per shift and scooter, each class with its instructor. A class with no scooter is listed as waiting for one.
- Vehicle pickers (route car select, booking forms, schedule, learner and enquiry forms) list running vehicles of the right type only: cars for car routes and courses, scooters for scooter courses. Booking a not-running vehicle is refused (`vehicle_unavailable`).
- `rerouteVehicle` applies the same rule to a scooter that stops running: each of its classes goes to a spare running scooter free at the same time (same instructor and time), else it gets `needs_rebooking`. A scooter with planned classes that is not running shows the `vehicle_not_running` error and a "Re-plan" button.
- Seed: today has two scooter classes and every upcoming scooter lesson is on a running scooter (the seed throws otherwise).

## New bookings join a route automatically

- **Which bookings.** Any car lesson with a pickup (admin booking, learner self-booking `POST /api/lessons`, trial from an enquiry, lesson moved with `PATCH`). Scooter lessons are placed on a running scooter at the school (no route). Simulator/theory: unchanged.
- **Slots offered.** `GET /api/availability` and the admin booking form offer car-lesson times that a route can actually take: for every route that date+shift on a running car with < 4 riders, the next back-to-back turn time (after its last turn, return before shift end); plus, if a spare running car exists that shift, new-route start times (the existing slot grid). Each slot says `route: { id, car, ridersBefore }` or `newRoute: true`.
- **Placing.** `placeOnRoute(lesson)`: if the chosen time is a route's next turn → join it (`route_id`, `vehicle_id`, instructor = route's planned instructor or the booked one if free). Several routes fit → the one whose pickups are nearest the learner's pickup. Only a new-route slot fits → create a route on a spare running car (it shows `under_filled` until it has 3 learners). Nothing fits → refuse with 409 and the next times that do fit.
- **Cancel / no-show** on a planned route: remove the turn and close the gap (later turns move up), notify the learners whose time changed; a route left empty is `cancelled`.
- **Instructor on leave.** A route whose planned instructor is on leave that date gets a `planned_instructor_on_leave` warning with a picker of free instructors on shift (anyone who scans the car still takes it).
