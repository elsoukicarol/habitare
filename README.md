# Habitare

[![CI](https://github.com/elsoukicarol/habitare/actions/workflows/ci.yml/badge.svg)](https://github.com/elsoukicarol/habitare/actions/workflows/ci.yml)

A property-maintenance platform for residential buildings. Tenants report a
problem from their phone, the building's maintainer acknowledges it, proposes a
visit time and resolves it, and the tenant signs off — or disputes the fix.
Maintainers also publish announcements to their buildings and record expenses.

The repo holds both halves: an **Expo / React Native** mobile app and a
**NestJS / PostgreSQL** API.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/tenant-home-light.png" />
    <img src="docs/screenshots/tenant-home.png" width="200" alt="Tenant home: active request progress and request list" />
  </picture>
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/request-detail-light.png" />
    <img src="docs/screenshots/request-detail.png" width="200" alt="Request detail with a visit time proposed by the maintainer" />
  </picture>
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/new-request-light.png" />
    <img src="docs/screenshots/new-request.png" width="200" alt="New request form with category, priority and photos" />
  </picture>
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/maintainer-home-light.png" />
    <img src="docs/screenshots/maintainer-home.png" width="200" alt="Maintainer dashboard: requests to acknowledge, in progress and awaiting sign-off" />
  </picture>
</p>
<p align="center"><sub>Tenant home · a proposed visit · reporting a problem · the maintainer's dashboard</sub></p>

## Try it

**[Open the live demo →](https://elsoukicarol.github.io/habitare/)** — the
mobile app, running in your browser against a real deployed API. On a computer
it opens inside a phone frame; on a phone it runs full screen, and **Add to Home
Screen** installs it with its own icon. Sign in with one tap on the login
screen, or by hand:

| Role | Email | Password |
|---|---|---|
| Tenant | `tenant@habitare.example` | `habitare-demo` |
| Maintainer | `maintainer@habitare.example` | `habitare-demo` |

Log in as the tenant in one window and the maintainer in another to watch a
request move between them. A few things to know:

- **The first load can take up to a minute.** The API runs on a free tier that
  sleeps when idle; the app shows a wake-up screen until it answers.
- **The data resets every night** (03:00 UTC). Anything you create is shared
  with other visitors until then, so please keep it civil.
- **Emails are never sent.** Invitations and password resets are logged
  instead; the `.example` addresses could not receive them anyway.
- **Push notifications are mobile-only** and not part of the web demo.

How the demo is hosted, for free, is in [`docs/DEMO.md`](docs/DEMO.md).

## What it does

| Role | Can |
|---|---|
| **Tenant** | Submit a maintenance request with photos · accept or decline proposed visit times · sign off a resolution or dispute it · read building announcements · get push notifications and visit reminders |
| **Maintainer** | Work a queue of requests across assigned buildings · acknowledge, schedule, comment, resolve · publish announcements now or at a scheduled time · record expenses with receipts · invite tenants |
| **Super admin** | Manage users, buildings, units and assignments through the admin API (no mobile UI) |

A request moves through `OPEN → ACKNOWLEDGED → IN_PROGRESS → RESOLVED → CLOSED`,
with `DISPUTED` when the tenant rejects a fix. Every transition is recorded on a
timeline the tenant can see.

## Architecture

```mermaid
flowchart LR
  subgraph Phone
    App["Expo app<br/>React Native · TanStack Query · Zustand"]
  end
  subgraph Server
    API["NestJS API<br/>/api/v1"]
    Jobs["pg-boss workers<br/>scheduled announcements<br/>visit reminders"]
  end
  DB[(PostgreSQL)]
  S3[(S3<br/>photos & receipts)]
  FCM[Firebase Cloud Messaging]
  SES[AWS SES]

  App -- "JWT · REST" --> API
  API --> DB
  Jobs --> DB
  API --> S3
  API --> FCM
  Jobs --> FCM
  API --> SES
  FCM -. push .-> App
```

## Engineering notes

A few decisions worth calling out — each is documented in more depth in the
app-level docs.

- **One contract, generated.** The API emits an OpenAPI document from its
  controllers and class-validator DTOs; the mobile app generates its request
  types from that file (`npm run contract`). Before the two apps shared a repo,
  client types were hand-written and drifted silently.
- **Enum drift is checked, not hoped away.** The client mirrors a few server
  enums as string-literal unions, where a mismatch is a runtime 400 rather than
  a compile error. [`enum-parity/check.mjs`](.claude/skills/enum-parity/check.mjs)
  compares them against the contract and runs in CI.
- **Tenancy is checked in the service layer, not just by role.** By-id reads
  of buildings, requests, expenses and announcements go through
  [`tenancy.ts`](apps/api/src/common/tenancy/tenancy.ts) assertions and return
  404 for an out-of-scope resource, so those IDs can't be probed. (The nested
  schedule, comment and sign-off routes still answer 403; see
  [`SECURITY_REVIEW.md`](apps/api/SECURITY_REVIEW.md) C2.) Auth, role and
  rate-limit guards are global, so a new route is protected by default.
- **Background jobs live in the same Postgres.** Scheduled announcements and
  visit reminders run on [pg-boss](https://github.com/timgit/pg-boss). Jobs are
  enqueued inside the transaction that causes them, so a rolled-back change
  never leaves a job behind, and handlers re-check state at run time instead of
  relying on cancellation.
- **Time zones are explicit.** Columns that name an instant (visit times,
  publish times) are `timestamptz`, and tests round-trip them through UTC.
- **Security review, followed up.** An audit of an earlier version of the API
  found missing tenancy checks, an open CORS policy and unbounded uploads; see
  [`SECURITY_REVIEW.md`](apps/api/SECURITY_REVIEW.md) for each finding and how
  it was resolved.

## Tech stack

| | |
|---|---|
| **Mobile** | Expo SDK 57 · React Native 0.86 · React 19 · TypeScript · React Navigation 7 · TanStack Query 5 · Zustand · React Hook Form + Zod · i18n-js · expo-notifications + FCM |
| **API** | NestJS 11 · TypeORM · PostgreSQL 16 · Passport JWT · class-validator · Swagger · pg-boss · AWS S3 & SES · firebase-admin |
| **Quality** | Jest on both sides, API e2e tests against a real Postgres · ESLint + Prettier · GitHub Actions |

## Repository layout

```
apps/
  api/       NestJS API         → apps/api/README.md
  mobile/    Expo mobile app    → apps/mobile/README.md
scripts/
  dev.sh     runs both apps in one terminal
.claude/     shared agent workflows (review, migrations, enum parity)
```

The two apps deliberately don't use npm workspaces: each keeps its own
`node_modules` and lockfile, because Metro and hoisted dependencies don't mix
and the apps share no runtime code. Their feature folders mirror each other:
`announcements`, `auth`, `buildings`, `expenses`, `invitations`,
`notifications`, `requests`.

## Running it locally

**Prerequisites:** Node 22.12+, PostgreSQL 16, Docker (for local file storage),
and Xcode or Android Studio for a simulator. Push notifications need your own
Firebase project; everything else runs without one.

```bash
git clone https://github.com/elsoukicarol/habitare.git
cd habitare
npm run setup                          # installs both apps

cp apps/api/.env.example apps/api/.env
cp apps/mobile/.env.example apps/mobile/.env
# edit apps/api/.env: database credentials and JWT secrets at minimum

npm run storage                        # local S3 (S3Mock) for photos and receipts;
                                       # set the AWS_S3_* values .env.example describes

createdb tenant_landlord_app           # or match DB_NAME in .env
npm --prefix apps/api run migration:run
npm run contract                       # generates the mobile app's API types

npm run dev                            # API + Expo dev server together
```

> The API refuses to start without `JWT_SECRET` and `CORS_ORIGINS`; other
> settings fall back to defaults that only suit local development, and
> `JWT_REFRESH_SECRET` is needed the first time a refresh token is issued
> (including by `POST /admin/bootstrap`).

**First user.** With the API running, open Swagger at
<http://localhost:3000/api/v1/docs> and call `POST /admin/bootstrap` to create
the super admin (it only works while none exists). Then use the admin endpoints
to create a building, a unit, a maintainer and a tenant, and sign in to the app
as either.

### Useful commands

| Command | |
|---|---|
| `npm run dev` | API and Expo together; Ctrl-C stops both |
| `npm run api` / `npm run mobile` | Either app on its own |
| `npm run storage` | Local S3-compatible storage in Docker, for uploads |
| `npm run contract` | Regenerate the OpenAPI document and client types |
| `npm run typecheck` | Typecheck both apps |
| `npm test` | Unit tests for both apps |
| `npm --prefix apps/api run test:e2e` | API end-to-end tests (needs Postgres) |

## Documentation

- [`apps/api/README.md`](apps/api/README.md) — API setup and scripts
- [`apps/api/PROJECT_DOCUMENTATION.md`](apps/api/PROJECT_DOCUMENTATION.md) — domain model, endpoints, patterns, testing
- [`apps/api/SECURITY_REVIEW.md`](apps/api/SECURITY_REVIEW.md) — audit findings and their resolution
- [`apps/mobile/README.md`](apps/mobile/README.md) — mobile setup and scripts
- [`apps/mobile/DEVELOPING.md`](apps/mobile/DEVELOPING.md) — mobile architecture and recipes
- [`docs/DEMO.md`](docs/DEMO.md) — how the public demo is deployed and reset
- [`CLAUDE.md`](CLAUDE.md) — working notes and gotchas for anyone (human or agent) changing the code

## License

[MIT](LICENSE)
