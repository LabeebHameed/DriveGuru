# Student pickup integration

Home shows the enrolled course first. For the next scheduled lesson, place the route and waiting point on the left and the vehicle registration, model and instructor on the right. Stack them on narrow phones. Keep the instructor and time visible even when dispatch details are unavailable.

## Data needed from dispatch

Use the scheduled lesson ID to resolve its assigned vehicle, pickup label, route geometry, pickup coordinates and last reported vehicle position. Never select a vehicle just because it is available. A route preview should identify the waiting point independently of the vehicle position. Do not send an address or QR token to a public image generator.

## Check-in

1. The assigned instructor requests check-in for a scheduled lesson. Only the enrolled student should receive the prompt, on either student page.
2. No declines this request. The instructor can send another request. Yes displays a short-lived QR code specific to this request.
3. The assigned instructor scans it. The server must reject an expired, declined, previously used or mismatched request. Only a successful scan starts the lesson.
4. Starting a class leaves the completed count unchanged. Instructor completion updates the lesson status and the report. Until actual driving time is recorded, durations represent scheduled minutes for completed lessons.

## Acceptance checks

Use separate browser profiles for Yasin and Dawn. Confirm Priya cannot see Yasin's prompt and Sam cannot start Dawn's lesson. Test declining, resending, expiry, duplicate scans and page reload. Check that the daily report attributes the lesson to the school date in Pune and that a refresher course has no fixed quota.

## Wiring the local prototype

Dawn's authenticated instructor actions can import the server-only functions in
`@/features/student/dispatch`. Call `sendPickup(lessonId, vehicleId, label, route, false)`
for the route preview, then repeat with `true` on arrival. Supply ordered
[longitude, latitude] pairs from the vehicle to the waiting point. Pass the
scanner's raw text to `scanPickup(lessonId, token)`. Only a true result starts
check-in. Record completion through the school's lesson workflow separately.

The student UI polls while visible. Check-ins are in process memory, so both
roles must use the same server process. Before deployment, Labeeb needs to
provide persistent shared storage with atomic redemption and lesson status
updates. The current schema has no vehicle-to-lesson assignment, so the
instructor selects an available vehicle. The route is a schematic with a link
to Maps, not live GPS. No instructor UI or shared files are changed here.
