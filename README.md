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
| Instructor | dawn.instructor@driveguru.test, sam.instructor@driveguru.test |
| Student | yasin.student@driveguru.test, priya.student@driveguru.test |

See [CONTRIBUTING.md](CONTRIBUTING.md) for folder ownership and workflow.
