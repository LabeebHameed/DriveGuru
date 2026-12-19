# Student vehicle check-in

1. Print the current sticker from the admin dashboard. Replacing a sticker invalidates the old code.
2. In Vehicle, the instructor scans the sticker. The student dashboard shows the assigned model and registration for today's matching lesson.
3. The instructor can open My lessons, tap the student and choose Notify student of arrival. The student's Home page offers a five-minute check-in prompt. Students can also scan directly on Home when the vehicle is assigned.
4. The student scans the same vehicle sticker. The server checks today's booking, the instructor, the vehicle type and capacity.
5. The instructor verifies that the student is present and confirms pickup. Only then can the instructor start driving. Ending the lesson records completion. Drop-off clears the active pickup.

The seeded pairs are Sam and Priya for the Activa, and Dawn and Yasin for a car. Use separate browser profiles for the two roles. Camera access needs HTTPS or localhost.

## Storage and demo mode

The live sticker contains `driveguru:vehicle:<qr UUID>`. It identifies the vehicle. A copied sticker alone cannot confirm attendance. Assignments, pickup approval and lesson status use the shared database. The optional arrival prompt is process-local and expires. Direct scanning still works after a server restart.

Development-only sample stickers use the separate DG1 format. Simulate arrival uses in-memory demo records and never changes live attendance. The demo map is illustrative. To send a real route, pass ordered longitude and latitude pairs to `sendPickup`. A notification without coordinates does not invent a route.

The student scanner loads a local copy of jsQR 1.4.0 on demand. The Apache-2.0 license is in vendor/jsqr.LICENSE. The npm distribution was converted to ESM and minified with esbuild 0.28.2 using --bundle --minify --format=esm.
