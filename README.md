# Habitare Backend

NestJS 11 + TypeORM 0.3 + Postgres. Serves the Habitare property-management API at `/api/v1`.

Three end-user roles (`tenant`, `landlord`, `maintainer`) plus an internal `super_admin`. A tenant reports a problem → a maintainer schedules and resolves it → the tenant signs off. Landlords observe their portfolio.

## Quickstart

```bash
# 1. Install
npm install

# 2. Config
cp .env.example .env
# Edit .env — at minimum set JWT_SECRET, JWT_REFRESH_SECRET, CORS_ORIGINS.

# 3. Start Postgres (Docker example)
docker run -d --name habitare-pg \
  -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=tenant_landlord_app \
  -p 5432:5432 postgres:16

# 4. Apply migrations
npm run migration:run

# 5. (Optional, for e2e tests) create a test DB
PGPASSWORD=postgres psql -h localhost -U postgres \
  -c "CREATE DATABASE tenant_landlord_app_test;"

# 6. Run
npm run start:dev
```

Swagger UI: [http://localhost:3000/api/v1/docs](http://localhost:3000/api/v1/docs)

## Common scripts

| Command | What it does |
|---|---|
| `npm run start:dev` | Watch-mode dev server |
| `npm run build` | Compile to `dist/` |
| `npm run test` | Unit tests (Jest) |
| `npm run test:e2e` | E2E tests against real Postgres (requires `tenant_landlord_app_test` DB) |
| `npm run migration:generate -- src/migrations/Name` | Diff entities vs. DB and generate a migration |
| `npm run migration:run` | Apply pending migrations |
| `npm run migration:revert` | Revert the most recent migration |
| `npm run openapi:dump` | Emit `openapi.generated.json` from decorators |

## Further reading

- **[PROJECT_DOCUMENTATION.md](PROJECT_DOCUMENTATION.md)** — full developer guide: architecture, every endpoint, cross-cutting patterns (tenancy, transactions, attachments, timeline events), testing harness, known gaps.
- **[NESTJS_GUIDE.md](NESTJS_GUIDE.md)** — primer on NestJS concepts if you're new to the framework.
- **[BACKEND_AUDIT_REPORT.md](BACKEND_AUDIT_REPORT.md)** — historical audit that shaped the current code.
- **[src/migrations/](src/migrations/)** — authoritative schema history.

## Repository layout (1-liner)

```
src/
├── main.ts                 bootstrap + Swagger + global pipes/interceptors/filters
├── app.module.ts           root module
├── data-source.ts          TypeORM CLI entry point
├── migrations/             baseline + incremental migrations
├── config/                 database / JWT / Firebase config factories
├── common/                 shared infra
│   ├── attachments/        polymorphic Attachment entity + service
│   ├── decorators/         @Roles, @CurrentUser, @ApiStandardErrors
│   ├── enums/              Role, RequestStatus, etc.
│   ├── events/             safeEmit helper
│   ├── filters/            HttpExceptionFilter (response envelope)
│   ├── guards/             JwtAuthGuard, RolesGuard
│   ├── interceptors/       TransformInterceptor, LoggingInterceptor
│   ├── pagination/         PaginationQueryDto + Paginated<T>
│   ├── services/           S3Service, EmailService (global)
│   ├── tenancy/            assertCanAccess* helpers
│   └── upload/             multer config (10 MB + MIME allow-list)
├── health/                 GET /health
└── modules/                feature modules
    ├── admin/              super-admin CRUD + unit assignment
    ├── announcements/
    ├── auth/               login, logout, /auth/me, password reset
    ├── buildings/
    ├── expenses/           list, summary, flag, receipt redirect
    ├── invitations/        unified create + by-token flow + revoke
    ├── notifications/      feed + devices
    ├── owner/              GET /portfolio/dashboard
    ├── requests/           full maintenance-request lifecycle
    └── users/              GET /users/{id}
test/
├── setup-env.ts            process.env for tests
├── db-test-app.ts          real-DB test harness
├── fixtures.ts             factory builders
├── *.e2e-spec.ts           integration specs
```

## Status

All 42 Release A spec endpoints + 12 admin endpoints are live. 100 tests pass (22 unit + 78 e2e). See [PROJECT_DOCUMENTATION.md § Known gaps](PROJECT_DOCUMENTATION.md#known-gaps) for the short list of response-shape items deferred for follow-up.
