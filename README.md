# DriveGuru

Driving school management system (Make-A-Ton 9.0). One Next.js app with three role areas: `/admin` (desktop web), `/instructor` and `/student` (mobile-first PWAs). Drizzle ORM on PGlite locally (no Docker) or Postgres via `DATABASE_URL`.

## Quick start

```
pnpm i
cp .env.example .env.local
pnpm db:migrate
pnpm db:seed
pnpm dev
```

## Demo logins

Password for every user (dev only): `driveguru`

| Role | Email |
|---|---|
| Admin | admin@driveguru.test |
| Instructor | dawn.instructor@driveguru.test (female, morning), sam.instructor@driveguru.test (male, evening); also meera, rahul, anita, vikram, sunita, imran, ganesh (sick today), nitin `.instructor@driveguru.test` |
| Student | yasin.student@driveguru.test (Car Learner, 5 done + upcoming), priya.student@driveguru.test (Two-Wheeler) |
| Student (scenarios) | neha.student@ (lesson 12/20, weak reverse parking and hill start), rohan.student@ (booked in the broken-down Car 7 today), omkar.student@ (past course count, extra lessons at 450), mira.student@ (passed on second attempt), pranav.student@ (joined today, docs pending) `driveguru.test` |

Demo data is set in Kodungallur (Thrissur, Kerala): `KL-47` vehicles, Kerala names and pickup points within the 10 km service radius. Two enquiries sit outside it, and two instructors have a car checked out with live positions on `/admin/routes`.

Maps use MapLibre with OpenFreeMap (no key). Optional: `NEXT_PUBLIC_MAPBOX_TOKEN` switches the map style to Mapbox Streets and `MAPBOX_TOKEN` makes road routing use Mapbox instead of the public OSRM server. Routing, QR checkout and boarding are described in [docs/ROUTING.md](docs/ROUTING.md); the phone endpoints are in [docs/API.md](docs/API.md).

See [CONTRIBUTING.md](CONTRIBUTING.md) for folder ownership and workflow.
