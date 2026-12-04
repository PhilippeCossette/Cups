# Cups

Multi-tenant loyalty app for independent cafés. Read [CLAUDE.md](CLAUDE.md) first: it holds the rules (especially the 🔒 tenant lock).

## Setup

Requires Node 22.18+.

```bash
npm install
cp .env.example .env        # then fill in the values
npm run db:migrate          # apply migrations to the main Neon branch
npm run db:migrate:test     # apply migrations to the test Neon branch (optional: tests do it too)
npm run dev                 # http://localhost:3000
```

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Dev server (loads `.env`, starts Sentry server-side if `VITE_SENTRY_DSN` is set) |
| `npm run build` | Production build |
| `npm run typecheck` | TypeScript check (strict) |
| `npm test` | Vitest. Runs against `DATABASE_URL_TEST` only, never main |
| `npm run db:generate` | Create a migration after editing `src/server/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |
| `npm run db:seed` | Add the demo cafés (Sacré Cœur + Café Test Nord). Safe to re-run |
| `npm run db:studio` | Browse the database |

## Database rules (short version)

- Schema: `src/server/db/schema.ts`. Change it, then `npm run db:generate`. Never edit the DB by hand.
- App code reads/writes café data **only** through `forCafe(cafeId)` from `src/server/db/tenant.ts`.
  Importing the raw `db` anywhere else in `src/` fails the test suite.
- A new tenant table needs `cafe_id` + index, an entry in `tenantTables`, and a case in
  `tests/tenant-isolation.test.ts` (a coverage test enforces the last two).
