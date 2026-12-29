# TripIt CRM

The TripIt operations dashboard, for staff only. Next.js 16, React 19, TypeScript, Tailwind CSS 4.

## Run it

```sh
npm ci
npm run dev      # http://localhost:3000
npm run check    # type check, lint, unit tests and build, before every pull request
npm run test:e2e # browser tests, on a build made with NEXT_PUBLIC_USE_MOCK=true
```

Development uses mock data, so no backend is needed. Add `?mock=slow`, `empty`, `error`, `forbidden` or `conflict` to any address to see that state. See `.env.example` for the settings.

### With the real backend

The backend is in this repository too, for this app and for the public website. It needs PostgreSQL 16. Copy `.env.example` to `.env.local`, set `NEXT_PUBLIC_USE_MOCK=false`, `DATABASE_URL` and `DEMO_PASSWORD`, then run `npm run dev`. The server creates the tables. Sign in as `admin@example.com` with that password.

```sh
TEST_DATABASE_URL=postgres://... npm test   # also runs the database tests. They empty that database
npm run db:generate                         # writes a migration after a change to src/server/schema.ts
```

## Where things go

```
src/
  app/         routes only: permission check, title, then a feature screen
  features/    one folder per area. A feature never imports another feature
  components/  shared UI with no knowledge of any one feature
  lib/         API client, query keys, auth, formatting
  server/      the backend. No screen may import it
drizzle/       database migrations
```

Imports only point downwards: app, features, components, lib. ESLint enforces it.

The calls and shapes the backend has to provide are in [docs/api-contract.md](docs/api-contract.md).

## Rules

- The server decides prices, late fees, refunds, seats, permissions and allowed actions. The client displays them.
- Money is an integer number of piastres. It is never shown as paid before the server confirms it.
- Dates and times are shown in Cairo time.
- Check a permission key, never a role name.
- Colors come from tokens that carry the light and dark theme.
- Spelling is "installment". Yellow always has dark text.
- Every screen works from 320 px up without sideways scrolling, and has loading, empty and error states.
