# Vehicle check-in

1. Run the database migrations before serving the combined branch. Keep existing student and instructor accounts. Seed only a new, empty development database because seeding replaces existing data.
2. Sign in as admin and print the current sticker from **Vehicle QR stickers**. Both roles use the same sticker. Previous student-only DG1 samples are incompatible.
3. Use separate browser profiles for the instructor and student. Camera access requires HTTPS or localhost. The seeded pairs are Dawn and Yasin for a car, and Sam and Priya for the scooter. Both need a scheduled lesson today in Pune.
4. In **Vehicle**, the instructor scans the sticker to claim the vehicle. On **Home** select the scheduled student and choose **Notify student of arrival**.
5. On any student page, accept the invitation and scan the matching sticker. An incorrect scan allows retry. A declined or expired invitation can be resent.
6. Confirm the student is physically present, then choose **Confirm pickup** and **Start driving**. The timer uses the scheduled duration. **End session** records completion in the lesson report. **Mark dropped off** clears the active pickup.

The code contains a public fleet QR UUID. A sticker alone cannot confirm attendance. The database holds assignments, pickup approvals, driving timestamps until drop-off, and lesson status. Five-minute invitations are kept in the server process. Use one server instance and resend pending invitations after a restart.

Schedule changes use the shared availability API when its lesson schema is present. On this branch the school grid checks the existing instructor, student, course vehicle type and availability in the database. Active pickups cannot move.
