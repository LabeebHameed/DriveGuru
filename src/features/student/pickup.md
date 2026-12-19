# Student vehicle check-in

The assigned instructor calls `sendPickup(lessonId, vehicleId, label, route, false)`
from an authenticated instructor action to share the route. Use ordered
[longitude, latitude] pairs from the car to the waiting point. Repeat with
`true` on arrival. The instructor UI still needs to call this function.

The student can decline or accept the arrival request. Accepting opens the
rear camera for a five-minute check-in. Only decoded text goes to the server.
The server checks the student, scheduled lesson, instructor and current
vehicle assignment. A mismatch allows retry. Starting the class leaves the
completed count unchanged until the instructor records completion.

## Vehicle stickers

Generate one sticker per vehicle using
`stickerImage(stickerCode(vehicle.id), vehicle.name, vehicle.regNumber)`.
Each QR contains DG1: followed by the vehicle UUID in unpadded base64url.
The printed details identify the vehicle to the student. The server uses
the database record for the actual comparison. Reprint after replacing a
vehicle record or changing the printed details. Reseeding creates new UUIDs.

In development, expand **Demo vehicle stickers** on Home. Download a sticker
and display it on another screen, or select its file in the scanner. Use
**Simulate arrival**, then **Yes**. The seeded Swift should match Yasin's
dashboard. The i10 should be rejected. Use HTTPS or localhost for camera access.

## Deployment

A sticker can be copied. It identifies a vehicle and does not prove physical
presence. Retain the assigned instructor's arrival confirmation. The current
check-ins use one server process and need shared transactional storage for
multi-instance deployments. The demo uses separate records and never writes
lesson completion. On this branch the instructor supplies the vehicle ID
because the shared lesson schema does not yet store it.

The scanner loads a local copy of jsQR 1.4.0 on demand. The Apache-2.0 license
is in vendor/jsqr.LICENSE. The npm distribution was converted to ESM and
minified with esbuild 0.28.2 using --bundle --minify --format=esm.
