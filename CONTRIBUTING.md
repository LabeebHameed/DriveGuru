# Contributing

## Ownership

| Path | Owner |
|---|---|
| `src/app/admin/**`, `src/features/admin/**` | Labeeb (admin, desktop web) |
| `src/app/instructor/**`, `src/features/instructor/**` | Dawn (instructor, mobile PWA) |
| `src/app/student/**`, `src/features/student/**` | Yasin (student, mobile PWA) |
| `src/components/ui/**`, `src/app/globals.css` | Vishnu (design system) |
| `src/server/**`, `src/db/**`, `src/components/shell/**`, `src/proxy.ts`, config, CI | Labeeb (shared) |
| `src/app/login/`, `src/app/page.tsx` | Labeeb (shared) |

Vishnu may also edit the UI of every page under `src/app/admin`, `instructor` and `student`: markup and styling only, not data, queries or actions.

Schema lives in one file per domain: `src/db/schema/<domain>.ts`.

## Rules

- Only edit your own folder. Shared code changes go through Labeeb.
- Branches: `feat/<nn>-<area>-<name>` (e.g. `feat/02-student-booking`).
- Merge your feature branch into `main` when it is ready (no PR required for now). Keep `pnpm typecheck && pnpm lint && pnpm test && pnpm build` green first.
- Small commits with conventional messages (`feat:`, `fix:`, `chore:`).

## Commands

```
pnpm dev          # dev server
pnpm typecheck    # next typegen && tsc
pnpm lint
pnpm test
pnpm build
pnpm db:generate  # after editing src/db/schema/*
pnpm db:migrate
pnpm db:seed
```
