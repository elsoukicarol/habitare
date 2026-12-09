# Habitare API

NestJS 11 + TypeORM + PostgreSQL. Serves the Habitare property-maintenance API
at `/api/v1`. See the [root README](../../README.md) for what the product does
and how the two apps fit together.

Roles are `TENANT`, `MAINTAINER` and an internal `SUPER_ADMIN`. A tenant reports
a problem → a maintainer schedules and resolves it → the tenant signs off or
disputes.

## Quickstart

From the repo root, `npm run setup` installs both apps. To work on the API alone:

```bash
# 1. Install
npm install

# 2. Config — the API won't start without JWT_SECRET and CORS_ORIGINS
cp .env.example .env
# Edit .env — at minimum DB_*, JWT_SECRET, JWT_REFRESH_SECRET, CORS_ORIGINS.

# 3. Start Postgres (Docker example)
docker run -d --name habitare-pg \
  -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=tenant_landlord_app \
  -p 5432:5432 postgres:16

# 4. Apply migrations
npm run migration:run

# 5. Run
npm run start:dev
```

Swagger UI: <http://localhost:3000/api/v1/docs>. To create the first user, call
`POST /admin/bootstrap` there; it succeeds only while no super admin exists.

pg-boss creates its own `pgboss` schema on first start; it is not part of the
TypeORM migrations.

## Common scripts

| Command | What it does |
|---|---|
| `npm run start:dev` | Watch-mode dev server |
| `npm run build` | Compile to `dist/` |
| `npm run typecheck` | Typecheck the build config (`tsc --noEmit -p tsconfig.json` also covers tests) |
| `npm test` | Unit tests (Jest, no database) |
| `npm run test:e2e` | End-to-end tests against a real Postgres (see below) |
| `npm run migration:generate -- src/migrations/Name` | Diff entities against the DB and generate a migration |
| `npm run migration:run` | Apply pending migrations |
| `npm run migration:revert` | Revert the most recent migration |
| `npm run openapi:dump` | Build, then write `openapi.generated.json` |

After changing a DTO or controller, run `npm run contract` from the repo root: it
regenerates `openapi.generated.json` and the mobile app's types from it. CI fails
if the committed contract is stale.

## Tests

Unit specs live beside the code (`src/**/*.spec.ts`). The e2e suite in `test/`
boots the full app against Postgres; `test/setup-env.ts` supplies defaults
(`postgres`/`postgres`@`localhost:5432`, database `tenant_landlord_app_test`),
and each can be overridden with the usual `DB_*` variables:

```bash
createdb tenant_landlord_app_test
npm run test:e2e
```

## Further reading

- **[PROJECT_DOCUMENTATION.md](PROJECT_DOCUMENTATION.md)** — architecture, every endpoint, cross-cutting patterns (tenancy, transactions, attachments, timeline events, background jobs), testing, known gaps.
- **[SECURITY_REVIEW.md](SECURITY_REVIEW.md)** — findings from an audit of an earlier version, and how each was resolved.
- **[NESTJS_GUIDE.md](NESTJS_GUIDE.md)** — primer on NestJS concepts, using this codebase as the example.
- **[src/migrations/](src/migrations/)** — authoritative schema history.

## Repository layout

```
src/
├── main.ts                 bootstrap + Swagger + global pipes/interceptors/filters
├── app.module.ts           root module; global throttler, JWT and roles guards
├── data-source.ts          TypeORM CLI entry point
├── migrations/             schema history
├── config/                 database / JWT / Firebase config factories
├── common/                 shared infra
│   ├── attachments/        polymorphic Attachment entity + service
│   ├── decorators/         @Roles, @CurrentUser, @Public, @ApiStandardErrors
│   ├── enums/              Role, RequestStatus, etc.
│   ├── events/             safeEmit helper
│   ├── filters/            HttpExceptionFilter (response envelope)
│   ├── guards/             JwtAuthGuard, RolesGuard
│   ├── interceptors/       TransformInterceptor, LoggingInterceptor
│   ├── jobs/               pg-boss wrapper (scheduled announcements, visit reminders)
│   ├── pagination/         PaginationQueryDto + Paginated<T>
│   ├── services/           S3Service, EmailService (global)
│   ├── tenancy/            assertCanAccess* helpers
│   └── upload/             multer config (size limit + MIME allow-list)
├── health/                 GET /health
└── modules/                feature modules
    ├── admin/              super-admin CRUD, unit assignment, bootstrap
    ├── announcements/      immediate and scheduled announcements
    ├── auth/               login, logout, /auth/me (incl. notification prefs), password reset
    ├── buildings/
    ├── expenses/           list, summary, flag, receipt redirect
    ├── invitations/        create, accept by token, resend, revoke
    ├── notifications/      feed + push devices
    ├── requests/           full maintenance-request lifecycle
    └── users/              GET /users/{id}
scripts/
└── dump-openapi.ts         writes openapi.generated.json
test/
├── setup-env.ts            process.env defaults for tests
├── db-test-app.ts          real-DB test harness
├── fixtures.ts             factory builders
└── *.e2e-spec.ts           integration specs
```
