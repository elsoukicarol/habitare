# Habitare Backend — Developer Documentation

A NestJS 11 + TypeORM 0.3 + Postgres API serving the Habitare property-management mobile app. This document is the canonical reference for everyone working on the backend — it covers the domain, the architecture, every cross-cutting pattern, the full endpoint surface, the DB, the test harness, and the known deferred work.

For a quick setup guide see [README.md](README.md). For framework fundamentals see [NESTJS_GUIDE.md](NESTJS_GUIDE.md).

## Table of contents

- [1. Domain model](#1-domain-model)
- [2. Architecture & module layout](#2-architecture--module-layout)
- [3. Request lifecycle](#3-request-lifecycle)
- [4. Authentication & authorization](#4-authentication--authorization)
- [5. Endpoint surface](#5-endpoint-surface)
- [6. Cross-cutting patterns](#6-cross-cutting-patterns)
- [7. Database](#7-database)
- [8. Testing](#8-testing)
- [9. Environment variables](#9-environment-variables)
- [10. Operational runbook](#10-operational-runbook)
- [11. Known gaps](#11-known-gaps)

---

## 1. Domain model

### Roles

Four roles, UPPERCASE internally (DB enum `users_role_enum`), lowercased at the API boundary via `@Transform` on `User.role`.

| Role | Who | Can see |
|---|---|---|
| `tenant` | Renter in a unit | Their own requests, notifications, announcements targeted at their unit, their profile |
| `maintainer` | Building caretaker | Requests in buildings they're assigned to, expenses they log, their buildings' announcements |
| `landlord` | Property owner | Everything across buildings they own (read-only for most of it) |
| `super_admin` | Internal platform operator | Everything; used for onboarding and admin reshape |

**Admin role is out-of-scope for the consumer spec** — it lives under `/api/v1/admin/*` with Swagger-decorated endpoints, documented under the `Admin` tag.

### Aggregate overview

```
Building (ownerId, maintainerId)
  └─ Unit
       └─ UnitTenant (M:N tenant↔unit, with `isPrimary` flag — partial unique index
                      enforces one primary per unit)

MaintenanceRequest (referenceId REQ-001, tenantId, unitId, status)
  ├─ RequestComment             (tenant↔maintainer messaging)
  ├─ ScheduleProposal           (PENDING → ACCEPTED | COUNTER_PROPOSED | DECLINED;
  │                              partial unique enforces one PENDING per request)
  ├─ ResolutionSignoff          (on resolve; tenant signs → CLOSED)
  └─ RequestTimelineEvent       (append-only audit trail of every transition)

Expense (buildingId, recordedById, category, amount, date)
  └─ ExpenseFlag                (landlord-only, write-only in Release A)

Announcement (buildingId, createdById, type)
  └─ AnnouncementRecipient      (per-tenant read state)

Notification (userId, type, referenceId, referenceType)
DeviceToken (userId, token unique, platform)
Invitation (email, role, tokenHash, buildingId, unitId, usedAt, revokedAt)
PasswordResetToken (userId, tokenHash, expiresAt, usedAt)
Attachment (entityType, entityId, kind, s3Key, …)   [polymorphic]
```

### Request lifecycle (state machine)

```
OPEN → ACKNOWLEDGED → IN_PROGRESS → RESOLVED → CLOSED
                                     ↓
                                   DISPUTED (→ back to IN_PROGRESS after mediation)

Any → CLOSED_WITHOUT_RESOLVING (maintainer close)
```

Every transition writes a `RequestTimelineEvent` row inside the same DB transaction.

---

## 2. Architecture & module layout

### Top-level

- `main.ts` — bootstraps the app: global prefix `api/v1`, Swagger at `/api/v1/docs`, `helmet`, CORS allow-list, global `ValidationPipe`, global interceptors (`LoggingInterceptor`, `TransformInterceptor`), global `HttpExceptionFilter`.
- `app.module.ts` — root module. Imports `ConfigModule` (global), `TypeOrmModule.forRootAsync`, `EventEmitterModule`, `ThrottlerModule` (global `ThrottlerGuard` via `APP_GUARD`), `AttachmentsModule` (global), `HealthModule`, then every feature module.
- `data-source.ts` — standalone TypeORM `DataSource` for the CLI (`migration:generate|run|revert`). Reads `.env` via `dotenv`.
- `migrations/` — authoritative schema history. Baseline captures the Phase 0 entity graph.

### Feature modules (`src/modules/`)

Each feature module owns one aggregate and exposes a controller + service + entities. Imports flow one-way where possible; two known forwardRefs: `AuthModule ↔ InvitationsModule` (both need the other for the public invitation-accept flow that signs a login JWT).

| Module | Controllers | Responsibility |
|---|---|---|
| `auth/` | `AuthController` | Login, logout, `/auth/me`, profile patch, password reset, JWT refresh |
| `users/` | `UsersController` | `GET /users/{id}`, tenant search |
| `buildings/` | `BuildingsController` | Buildings list/detail, units list |
| `requests/` | `RequestsController` | Maintenance request lifecycle + scheduling + comments + sign-off |
| `announcements/` | `AnnouncementsController` | Announcement CRUD + mark-read + findById |
| `expenses/` | `ExpensesController` | Flat + per-building list/summary, receipt redirect, flag |
| `invitations/` | `InvitationsController`, `InvitationsPublicController` | Unified create, by-token accept, revoke, list |
| `notifications/` | `NotificationsController`, `DevicesController` | Feed + unreadCount + device register/unregister |
| `owner/` | `OwnerController` | `GET /portfolio/dashboard` |
| `admin/` | `AdminController` | Super-admin CRUD + unit assignment + bootstrap |
| `health/` | `HealthController` | `GET /health` liveness |

### Common infrastructure (`src/common/`)

- `attachments/` — polymorphic `Attachment` entity (`entity_type`, `entity_id`, `kind`, `s3_key`) + `AttachmentsService`. Replaces the old `simple-array` photo/PDF columns. Global module.
- `decorators/` — `@Roles(...roles)`, `@CurrentUser()`, `@ApiStandardErrors()` (composite Swagger 400/401/403/404/409).
- `enums/` — `Role`, `RequestStatus`, `RequestCategory`, `RequestPriority`, `ScheduleStatus`, `ExpenseCategory`, `AnnouncementType`, `NotificationType`, `Platform`.
- `events/safe-emit.ts` — `safeEmit(emitter, event, payload)` — fire-and-forget `emitAsync` with a `.catch(logger.error)`. Used by every producer so listener rejections surface in logs.
- `filters/http-exception.filter.ts` — translates any exception into `{ success: false, data: null, message, statusCode, errors?, details?, timestamp }`.
- `guards/` — `JwtAuthGuard` (extends `AuthGuard('jwt')` + rejects deactivated users at the strategy layer), `RolesGuard` (reads `@Roles()` metadata, returns `true` when unset).
- `interceptors/` — `TransformInterceptor` wraps every success response in `{ success: true, data, message, statusCode, timestamp }` and runs `instanceToPlain` so `@Exclude()` (password) and `@Transform()` (role lowercase) take effect. `LoggingInterceptor` logs method+URL+user+IP+latency — **does not log bodies** (so no password/token leak).
- `pagination/` — `PaginationQueryDto` (`page`/`limit` with `@Type(() => Number)` and `@Min`/`@Max`), `Paginated<T>`, `paginate()` helper.
- `services/` — `S3Service` + `EmailService` in a `@Global()` `S3Module` so any feature can import without explicit dependency.
- `tenancy/tenancy.ts` — `assertCanAccessRequest`, `assertCanAccessBuilding`, `assertCanAccessExpense`. Throws `NotFoundException` on mismatch (hides existence instead of leaking it via 403).
- `upload/multer-options.ts` — shared multer config: 10 MB limit, MIME allow-list helper. Every `@UseInterceptors(FilesInterceptor(...))` in the codebase goes through it.

---

## 3. Request lifecycle

### On the way in

```
HTTP request
  → helmet (security headers)
  → CORS check
  → ThrottlerGuard (global; 100/min default, 10/min on /auth)
  → JwtAuthGuard (per controller — rejects inactive users)
  → RolesGuard (per route — reads @Roles())
  → ValidationPipe (class-validator + class-transformer + whitelist)
  → LoggingInterceptor (in)
  → Controller method
     → Service
        → TypeORM / transactions / S3 / EmailService / EventEmitter
  → LoggingInterceptor (out)
  → TransformInterceptor (envelope + instanceToPlain)
  → HTTP response
```

Any thrown exception is caught by `HttpExceptionFilter` and emitted in the error envelope shape.

### Response envelope

**Every success response** is wrapped (via `TransformInterceptor`):

```json
{
  "success": true,
  "data": <your controller's return value, post instanceToPlain>,
  "message": "Success",
  "statusCode": 200,
  "timestamp": "2026-04-18T14:12:00.000Z"
}
```

**Every error response** (via `HttpExceptionFilter`):

```json
{
  "success": false,
  "data": null,
  "message": "Validation failed",
  "statusCode": 400,
  "errors": ["email must be an email"],
  "details": { "lockout_until": "..." },
  "timestamp": "2026-04-18T14:12:00.000Z"
}
```

`errors` is present when class-validator returns multiple messages. `details` is present when a thrown `HttpException`'s response object includes a `details` field — used for `lockout_until` on 423 and `possibleDuplicates` on duplicate-detection warnings.

### Paginated endpoints

Lists return (inside `data`):

```json
{
  "data": [ ... ],
  "total": 142,
  "page": 1,
  "limit": 20,
  "unreadCount": 3,
  "counts": { "pending": 2, "accepted": 5, "expired": 0, "revoked": 1 }
}
```

All pagination is offset-based. Cursor pagination is deferred (see Known gaps).

---

## 4. Authentication & authorization

### JWT

- **Access token**: 1-hour TTL (`JWT_EXPIRES_IN`). Signed with `JWT_SECRET`. Required env var — app fails to boot if unset.
- **Refresh token**: issued only via `POST /auth/refresh` rotation. Spec-compliant `POST /auth/login` response returns only `{ token, user }`. 7-day TTL. Separate secret `JWT_REFRESH_SECRET`.
- **Payload shape**: `{ sub: <user.id>, email, role: <lowercased> }`.
- **Validation**: `JwtStrategy.validate()` re-fetches the user from Postgres on every request. Role changes and deactivations take effect on next request — no token revocation needed.

### Lockout

`POST /auth/login` increments `users.failed_login_attempts` on every bad password. At 5 consecutive failures the row gets `locked_until = now() + 15 minutes` and subsequent attempts return **423 Locked** with `details.lockout_until` ISO string. A successful login resets the counter and clears the lock.

### Authorization model

Three layers stack:

1. **Route-level `@Roles(...)`** rejects wrong roles with **403**. Any handler without `@Roles()` is open to any authenticated user (unless the whole controller has `@Roles()`).
2. **Service-level tenancy check** via `assertCanAccessRequest/Building/Expense` throws **404 NotFoundException** on scope mismatch. Design choice: **never confirm existence of a resource the caller can't access**, so 404 not 403.
3. **Action-specific checks** inline (e.g., only the maintainer assigned to a building can acknowledge/resolve; only the tenant can dispute).

Example — `GET /maintenance-requests/:id`:

```ts
// Controller
@Get(':id')
@Roles(Role.TENANT, Role.MAINTAINER, Role.LANDLORD, Role.SUPER_ADMIN)  // layer 1
findOne(@Param('id') id, @CurrentUser() user) {
  return this.requestsService.findById(id, user);
}

// Service — layer 2 via helper
async findById(id, user) {
  const request = await this.repo.findOne({ where: { id }, relations: [...] });
  if (!request) throw new NotFoundException('Request not found');
  assertCanAccessRequest(user, request);  // throws 404 if scope mismatch
  return request;
}
```

### Password reset flow

```
POST /auth/forgot-password { email }    → always 204 (no enumeration)
                                        → server issues sha-256-hashed token in password_reset_tokens,
                                          sends raw token via SES to user.email

POST /auth/reset-password { token, newPassword }
                                        → looks up by hash
                                        → pessimistic_write lock
                                        → verifies not-used + not-expired
                                        → bcrypts newPassword, clears lockout
                                        → marks token used_at
                                        → 204
```

---

## 5. Endpoint surface

All routes under `/api/v1`. Swagger UI at [`/api/v1/docs`](http://localhost:3000/api/v1/docs).

### Auth

| Method | Path | Roles | Notes |
|---|---|---|---|
| POST | `/auth/login` | public | Returns `{ token, user: CurrentUserView }`. Lockout after 5 fails. |
| POST | `/auth/logout` | any auth | 204. Stateless — client drops token. |
| GET | `/auth/me` | any auth | Returns `CurrentUserView` with role-specific nested context (`tenantContext \| maintainerContext \| landlordContext`) + counts. |
| PATCH | `/auth/me` | any auth | Partial update of `name`, `language`, `notificationPrefs`. |
| POST | `/auth/forgot-password` | public | Always 204. |
| POST | `/auth/reset-password` | public | Consumes reset token. |
| POST | `/auth/refresh` | public | Refresh-token exchange. |

### Users

| Method | Path | Roles | Notes |
|---|---|---|---|
| GET | `/users/{id}` | any auth | Sparse `UserPublicView`. Email only to super_admin or landlord-viewing-maintainer. |

### Buildings

| Method | Path | Roles | Notes |
|---|---|---|---|
| GET | `/buildings` | super_admin, landlord, maintainer | Scoped; returns `BuildingView[]` with `unitCount`, `occupiedCount`. |
| GET | `/buildings/{id}` | super_admin, landlord, maintainer | `BuildingDetailView` with nested units, maintainer, stats. |
| GET | `/buildings/{id}/units` | super_admin, landlord, maintainer | `UnitView[]` with tenant + status. |

### Maintenance requests

| Method | Path | Roles | Notes |
|---|---|---|---|
| GET | `/maintenance-requests` | any auth | Paginated, scoped. |
| POST | `/maintenance-requests` | tenant | Multipart: title, description, category, priority, photos[]. Allocates `REQ-{n:03d}`. |
| GET | `/maintenance-requests/{id}` | any auth (scoped) | |
| POST | `/maintenance-requests/{id}/acknowledge` | maintainer | OPEN → ACKNOWLEDGED. |
| POST | `/maintenance-requests/{id}/resolve` | maintainer | Multipart: notes + evidence + optional PDF. |
| POST | `/maintenance-requests/{id}/sign-off` | tenant | RESOLVED → CLOSED. Optional signed-PDF. |
| POST | `/maintenance-requests/{id}/dispute` | tenant | RESOLVED → DISPUTED. |
| POST | `/maintenance-requests/{id}/close-without-resolving` | maintainer | → CLOSED. |
| GET | `/maintenance-requests/{id}/photo-urls` | any auth (scoped) | Presigned URLs. |
| GET | `/maintenance-requests/{id}/photos/:index` | any auth (scoped) | Streams. |
| POST | `/maintenance-requests/{id}/comments` | tenant, maintainer | |
| GET | `/maintenance-requests/{id}/signoff` | tenant, maintainer | |
| GET | `/maintenance-requests/{id}/signoff/pdf` | tenant, maintainer | |
| GET | `/maintenance-requests/{id}/signoff/attachments/:index` | tenant, maintainer | |
| GET | `/maintenance-requests/{id}/signoff/signed-pdf` | tenant, maintainer | |

### Schedule proposals

| Method | Path | Roles | Notes |
|---|---|---|---|
| POST | `/maintenance-requests/{id}/schedule-proposals` | tenant, maintainer | **Unified** — initial OR counter-propose. If PENDING exists from the other party, atomically marks it COUNTER_PROPOSED (with `supersededByProposalId`) and inserts new. Self-counter → 409. |
| GET | `/maintenance-requests/{id}/schedule` | any auth (scoped) | All proposals. |
| POST | `/maintenance-requests/{id}/schedule-proposals/{proposalId}/accept` | tenant, maintainer | → IN_PROGRESS; sets `scheduledDate`. |
| POST | `/maintenance-requests/{id}/schedule-proposals/{proposalId}/decline` | tenant, maintainer | Hard-no without counter. |

### Announcements

| Method | Path | Roles | Notes |
|---|---|---|---|
| GET | `/announcements` | any auth | Paginated. Tenant sees announcements they're a recipient of. |
| POST | `/announcements` | maintainer | `buildingId, title, message, type, unitIds[]?, tenantIds[]?`. |
| GET | `/announcements/{id}` | any auth (scoped) | |
| PATCH | `/announcements/{id}/read` | tenant | Marks read for this tenant. |

### Expenses

| Method | Path | Roles | Notes |
|---|---|---|---|
| GET | `/expenses` | super_admin, landlord, maintainer | Flat list. Query: `buildingId`, `category`, `from`, `to`, `sort` (`date:desc` etc.), `page`, `limit`. Scoped. |
| GET | `/expenses/summary` | super_admin, landlord, maintainer | Totals + byCategory. Required `from`, `to`. |
| POST | `/expenses` | maintainer | Multipart with optional receipt. |
| GET | `/expenses/{id}` | maintainer, landlord | |
| GET | `/expenses/{id}/receipt` | maintainer, landlord | **302 redirect** to presigned S3 URL. |
| PATCH | `/expenses/{id}` | maintainer | |
| POST | `/expenses/{id}/flag` | landlord | 204. Insert-only. |

### Portfolio

| Method | Path | Roles | Notes |
|---|---|---|---|
| GET | `/portfolio/dashboard` | landlord | Aggregated owner dashboard (one query for buildings, one grouped query for expenses). |

### Notifications + Devices

| Method | Path | Roles | Notes |
|---|---|---|---|
| GET | `/notifications` | any auth | `{ data, total, page, limit, unreadCount }`. Each item has `deepLink: { requestId? \| announcementId? \| proposalId? }`. |
| POST | `/notifications/mark-all-read` | any auth | 204. |
| POST | `/notifications/{id}/read` | any auth | |
| POST | `/devices` | any auth | Idempotent upsert by `token`. 201 on new, 200 on refresh. |
| DELETE | `/devices/{token}` | any auth | 204, idempotent. |

### Invitations

| Method | Path | Roles | Notes |
|---|---|---|---|
| GET | `/invitations` | super_admin, landlord, maintainer | Scoped; `counts: { pending, accepted, expired, revoked }`. |
| POST | `/invitations` | super_admin, landlord, maintainer | Unified. Body `{ email, role, buildingId?, unitId? }`. Permission matrix: landlord → maintainer/tenant for their buildings; maintainer → tenant for their units. |
| DELETE | `/invitations/{id}` | super_admin, landlord, maintainer | Revoke. Creator, super_admin, or building owner. |
| POST | `/invitations/{id}/resend` | super_admin, landlord, maintainer | Rotates token + extends expiry. |
| GET | `/invitations/by-token/{token}` | **public** | Details for the accept screen. |
| POST | `/invitations/by-token/{token}/accept` | **public** | Body `{ name, password }`. Creates user + role-specific assignment + marks used in one tx. Returns `{ token, user }`. |

### Admin (super_admin)

| Method | Path | Notes |
|---|---|---|
| POST | `/admin/bootstrap` | public; 403 once a super_admin exists |
| POST | `/admin/users` | Create user (password hashed) |
| GET | `/admin/users` | Paginated; filters `role`, `isActive`, `search` |
| GET | `/admin/users/{id}` | Full detail inc. email |
| PATCH | `/admin/users/{id}` | Re-hashes password if included |
| POST | `/admin/buildings` | Validates owner/maintainer role |
| GET | `/admin/buildings` | Paginated |
| PATCH | `/admin/buildings/{id}` | |
| POST | `/admin/buildings/{id}/units` | Add unit |
| POST | `/admin/units/{id}/tenant` | Assign tenant |
| DELETE | `/admin/units/{id}/tenant/{tenantId}` | Remove tenant (idempotent) |

### Health

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | `{ status: "ok" }` |

### Generated OpenAPI JSON

Run `npm run openapi:dump` → produces `openapi.generated.json` at repo root (65 operations, 12 tags). CI can diff this against `openapi-release-a.yaml` if you maintain both.

---

## 6. Cross-cutting patterns

### Tenancy helper

`src/common/tenancy/tenancy.ts` exports three assert functions. Each takes `(user, entity)`, returns void, throws `NotFoundException` on mismatch.

```ts
import { assertCanAccessRequest } from '../../common/tenancy/tenancy';

async findById(id: string, user?: User): Promise<MaintenanceRequest> {
  const request = await this.repo.findOne({ where: { id }, relations: [...] });
  if (!request) throw new NotFoundException('Request not found');
  if (user) assertCanAccessRequest(user, request);   // ← here
  return request;
}
```

The `user?` parameter is optional so internal callers (e.g., service-to-service) that already know they have the right context don't trigger the check.

### Transactions

Every multi-step write is wrapped in `this.dataSource.transaction(async (manager) => { … })`. Inside:

- Use `manager.getRepository(Entity)` — stays transactional.
- Do external I/O (S3, SES, PDF generation) **outside** the transaction. Pre-upload files, then the DB tx handles row inserts referencing the already-uploaded keys. If the tx rolls back, S3 objects become orphans that a sweeper job can later reap; the alternative (I/O inside tx) would hold a DB connection during multi-hundred-ms network calls.
- For invariants enforced by partial unique indexes (schedule proposals, unit tenancy), pre-allocate UUIDs + sequence the UPDATE before the INSERT so the index isn't violated mid-tx. Example in [`RequestsService.createScheduleProposal`](src/modules/requests/requests.service.ts).

### Timeline events

Every state transition on a `MaintenanceRequest` writes a row to `request_timeline_events` via the `logTimelineEvent` helper:

```ts
await logTimelineEvent(manager, {
  requestId,
  type: RequestTimelineEventType.ACKNOWLEDGED,
  actorId: user.id,
  note: 'optional',
  metadata: { proposalId: '...' },
});
```

Must be called inside the tx of the state change it describes. The event table is append-only; never UPDATE or DELETE rows.

### Event bus (`safeEmit`)

For non-critical side effects (push notifications, email triggers):

```ts
import { safeEmit } from '../../common/events/safe-emit';

safeEmit(this.eventEmitter, 'request.created', { request, building });
```

`safeEmit` uses `emitAsync` and catches listener rejections → logs under `EventBus`. Producer doesn't block on listeners. This closed audit finding M13.

### Attachments (polymorphic)

All file uploads write rows to the `attachments` table with `(entityType, entityId, kind, s3Key, filename, contentType, sizeBytes)`. Pre-allocate an S3 key via `AttachmentsService.buildKey()`, upload via `uploadFile()`, then `persist()` the metadata row (optionally inside a tx via the `manager` param).

`AttachmentsService.findByEntity` / `findOneByKind` / `requireOneByKind` resolve reads. `getSignedUrl` / `getStream` serve the file.

Kinds defined in `AttachmentKind`: `request-photo`, `signoff-attachment`, `signoff-summary-pdf`, `signoff-signed-pdf`, `expense-receipt`.

### Multer config

`src/common/upload/multer-options.ts`:

```ts
@UseInterceptors(FilesInterceptor('photos', 10, multerOptions(IMAGE_MIME_TYPES)))
```

Enforces **10 MB per file** and a MIME-type allow-list (`IMAGE_MIME_TYPES`, `DOCUMENT_MIME_TYPES`, `IMAGE_OR_DOCUMENT_MIME_TYPES`). Unit-tested in [`multer-options.spec.ts`](src/common/upload/multer-options.spec.ts).

### Pagination

`src/common/pagination/pagination-query.dto.ts`:

```ts
@Get()
findAll(@Query() query: PaginationQueryDto) {
  return this.service.list(query);
}
```

Service returns `paginate(data, total, page, limit)`. Caller receives `Paginated<T>` (wrapped again by `TransformInterceptor` so mobile sees `{ success, data: { data, total, page, limit } }`).

### Response-shape views

Services return entity objects for mutations, but for read endpoints with spec-specified shapes we translate via small `toXxxView()` helpers (e.g., `toBuildingView`, `toUnitView`, `toUserPublicView`, `toNotificationView`, `toInvitationView`). Keeps the HTTP boundary stable even when entities grow new columns.

---

## 7. Database

### Connection + migrations

- **Runtime**: `src/config/database.config.ts` reads env via `ConfigService`. `synchronize: false` unconditionally. Optional `DB_MIGRATIONS_RUN=true` auto-applies migrations on boot (off by default — run `npm run migration:run` explicitly in deploys).
- **CLI**: `src/data-source.ts` is a standalone `DataSource` the TypeORM CLI consumes for `migration:generate`, `migration:run`, `migration:revert`.

### Migrations workflow

```
1. Edit an entity
2. npm run migration:generate -- src/migrations/ShortName
3. Review the generated file carefully (check enum alterations, partial indexes)
4. npm run migration:run
5. Commit the migration file
```

Existing migrations in repo:

| File | Adds |
|---|---|
| `1776474682510-Baseline.ts` | Everything — base schema, all FKs with `onDelete`, the two partial unique indexes, `uuid-ossp`, `maintenance_request_ref_seq` |
| `1776515204146-AddInvitationRevokedAt.ts` | `invitations.revoked_at`, Phase 2 schedule-proposal columns (`decline_reason`, `responded_at`, `superseded_by_proposal_id`), `DECLINED` enum value |

### Key schema invariants

- **`schedule_proposals_one_pending_per_request`** — partial unique index: `UNIQUE(request_id) WHERE status = 'PENDING'`. Guarantees at the DB level that no request ever has two PENDING proposals.
- **`unit_tenants_one_primary_per_unit`** — partial unique: `UNIQUE(unit_id) WHERE is_primary = true`.
- **`maintenance_request_ref_seq`** — Postgres sequence. `RequestsService.create` does `SELECT nextval('maintenance_request_ref_seq')` inside the insert tx and formats `REQ-{n:03d}`.
- **FK onDelete matrix**: every `@ManyToOne` has an explicit `onDelete`. CASCADE for aggregate children (comments, proposals, signoffs within a request); RESTRICT for legally significant references (Building.owner, Expense.recordedBy, Signoff parties); SET NULL for informational references (Building.maintainer, Request.assignedTo, User.invitedBy).
- **Unique**: `users.email`, `device_tokens.token`, `invitations.token` (stores SHA-256 hash, not raw), `attachments.s3_key`, `maintenance_requests.reference_id`.

### Indexes (hot paths)

Added via `@Index()` on entity columns. Highlights: `buildings.owner_id`, `buildings.maintainer_id`, `units.building_id`, `unit_tenants.tenant_id`, `maintenance_requests.unit_id`, `maintenance_requests.tenant_id`, `request_comments.request_id`, `schedule_proposals.request_id`, `announcements.building_id`, `announcement_recipients.{announcement_id,tenant_id}`, `expenses.{building_id,date}`, compound `notifications(user_id, created_at)`, composite `attachments(entity_type, entity_id, kind)`, `request_timeline_events(request_id, occurred_at)`.

### TypeORM tips

- Use `@Index()` on columns appearing in `WHERE` — Postgres does **not** auto-index FKs.
- For enum swaps that reference partial indexes, drop the index first, do the enum swap, recreate (see `1776515204146-AddInvitationRevokedAt` for the pattern).
- `getRepository('table_name')` returns untyped rows (snake_case columns). Prefer `getRepository(EntityClass)` which uses the entity's column mappings.

---

## 8. Testing

### Layout

```
test/
├── setup-env.ts                      sets JWT_SECRET, DB_NAME, CORS_ORIGINS, etc.
├── db-test-app.ts                    createDbTestApp() + resetDatabase()
├── fixtures.ts                       createUser / createBuilding / createUnit /
│                                     assignTenant / createRequest / buildScenario
├── auth.e2e-spec.ts                  mock-based controller test (logout/401)
├── auth-flow.e2e-spec.ts             login lockout, me, patch-me, password reset
├── tenancy-isolation.e2e-spec.ts     mock-based controller tenancy check
├── schedule-flow.e2e-spec.ts         propose / counter / accept / decline state machine
├── request-transitions.e2e-spec.ts   acknowledge / dispute / close / sign-off / supersedes
├── supporting-reads.e2e-spec.ts      users, buildings, expenses, announcements
├── notifications-devices.e2e-spec.ts feed + mark-all-read + device upsert
├── invitations-flow.e2e-spec.ts      unified create, by-token accept, revoke, counts
├── expense-flag.e2e-spec.ts          landlord flag writes + tenancy
├── admin-flow.e2e-spec.ts            bootstrap, user filters, unit assignment
├── acceptance.e2e-spec.ts            Phase 8 — cross-resource tenancy, role-guard scan, timezone
├── health.e2e-spec.ts
└── jest-e2e.json                     maxWorkers: 1, testTimeout: 30s, transforms uuid ESM
```

### Real-DB harness

```ts
import { createDbTestApp, resetDatabase } from './db-test-app';

let app; let dataSource;

beforeAll(async () => {
  ({ app, dataSource } = await createDbTestApp());
});
afterAll(async () => await app.close());
beforeEach(async () => await resetDatabase(dataSource));
```

`createDbTestApp()` boots the full `AppModule`, calls `dataSource.synchronize(true)` (test-only shortcut — production uses migrations), creates the REQ-sequence, applies `ValidationPipe` + `TransformInterceptor` + `LoggingInterceptor` + `HttpExceptionFilter` exactly like production. The only difference from prod: schema is built from entities, not migrations.

`resetDatabase()` TRUNCATEs every table with CASCADE RESTART IDENTITY between tests.

### Fixtures

```ts
const { owner, maintainer, tenant, building, unit, request } = await buildScenario(dataSource);
```

Builds a whole owner/maintainer/tenant/building/unit/request tree. `createUser(ds, { role, name? })`, `createBuilding`, `createUnit`, `assignTenant`, `createRequest` are also exposed individually.

### Unit tests

- `src/common/tenancy/tenancy.spec.ts` — 17 cases on the access-helper matrix.
- `src/common/upload/multer-options.spec.ts` — MIME filter + size-limit wiring.
- `src/modules/auth/auth.service.spec.ts` — logout is a no-op.

### Commands

```bash
npm test                         # unit (Jest; rootDir=src)
npm run test:e2e                 # e2e against real Postgres
npm run test:cov                 # coverage
```

E2E runs serially (`maxWorkers: 1`) because each spec truncates the same test DB.

### Adding a new test

- **Unit**: drop `*.spec.ts` next to the code under `src/`. No DB.
- **E2E with real DB**: drop `*.e2e-spec.ts` in `test/`. Use the harness + fixtures. Truncate in `beforeEach`.
- **Mock-based integration**: see `test/tenancy-isolation.e2e-spec.ts` for the pattern — it overrides `JwtAuthGuard` and mocks the service via `overrideProvider`. Useful when booting the real DB is overkill.

---

## 9. Environment variables

From [`.env.example`](.env.example). `*` marks "will throw at boot if unset."

### Database

| Var | Default | Notes |
|---|---|---|
| `DB_HOST` | `localhost` | |
| `DB_PORT` | `5432` | |
| `DB_USERNAME` | `postgres` | |
| `DB_PASSWORD` | `postgres` | |
| `DB_NAME` | `tenant_landlord_app` | |
| `DB_MIGRATIONS_RUN` | `false` | Set `true` to auto-run pending migrations on boot |

### JWT

| Var | Default | Notes |
|---|---|---|
| `JWT_SECRET`* | — | Required. App throws at boot if unset. |
| `JWT_EXPIRES_IN` | `1h` | Access token TTL |
| `JWT_REFRESH_SECRET`* | — | Required when refresh endpoint is used |
| `JWT_REFRESH_EXPIRES_IN` | `7d` | |

### App

| Var | Default | Notes |
|---|---|---|
| `PORT` | `3000` | |
| `NODE_ENV` | `development` | |
| `APP_URL` | `http://localhost:3000` | Base URL for invite / reset links in emails |
| `CORS_ORIGINS`* | — | Comma-separated origin allow-list. App throws at boot if empty. |

### AWS / Firebase / SES (optional per feature)

| Var | Used by | Notes |
|---|---|---|
| `AWS_REGION` | S3 + SES | `us-east-1` default |
| `AWS_S3_BUCKET` | S3 | |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | S3 + SES | |
| `SES_FROM_EMAIL` | Invite + password-reset emails | Must be SES-verified |
| `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` | Push notifications | Optional — push sender no-ops if absent |

---

## 10. Operational runbook

### First-time local setup

```bash
cp .env.example .env               # edit JWT_SECRET, JWT_REFRESH_SECRET, CORS_ORIGINS
docker run -d --name habitare-pg \
  -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=tenant_landlord_app \
  -p 5432:5432 postgres:16
npm install
npm run migration:run
npm run start:dev
```

Open [http://localhost:3000/api/v1/docs](http://localhost:3000/api/v1/docs).

### Bootstrap the first super admin

```bash
curl -X POST http://localhost:3000/api/v1/admin/bootstrap \
  -H 'Content-Type: application/json' \
  -d '{"email":"root@example.com","password":"pass12345","name":"Root"}'
```

Returns `{ token, user }`. Subsequent calls return 403.

### Generate + apply a migration

```bash
# edit an entity
npm run migration:generate -- src/migrations/WhatChanged
# review src/migrations/<timestamp>-WhatChanged.ts
npm run migration:run
git add src/migrations/*.ts
```

### Regenerate OpenAPI JSON

```bash
npm run openapi:dump           # writes openapi.generated.json
```

### Deploy checklist

1. `JWT_SECRET` and `JWT_REFRESH_SECRET` set to strong random values.
2. `CORS_ORIGINS` contains only your mobile API hosts.
3. `DB_MIGRATIONS_RUN=true` OR run `npm run migration:run` as a deploy step.
4. `NODE_ENV=production`.
5. AWS credentials present for the services you need (S3 for uploads, SES for emails).
6. `synchronize` is hard-coded `false` — there is no "prod accidentally synced schema" footgun.

### Troubleshooting

| Symptom | Likely cause |
|---|---|
| Boot fails with `JWT_SECRET must be set` | `.env` missing or not loaded |
| `CORS_ORIGINS must be set (comma-separated allow-list)` | Empty/missing env var |
| E2E test hangs | Test DB missing; run the CREATE DATABASE step |
| `Migration failed, operator does not exist` on enum swap | Partial unique index references the enum — drop the index before the swap, recreate after |
| `uuid/dist-node/index.js SyntaxError: Unexpected token 'export'` in tests | `uuid@13` ESM. Jest config has `transformIgnorePatterns: ['node_modules/(?!uuid)']` — verify `test/jest-e2e.json`. |
| `Connection terminated` warning from pg during test shutdown | Benign — TypeORM closes the pool after the app is disposed. |

---

## 11. Known gaps

Response-shape items deferred in favor of delivering the endpoint surface. None are functionally broken; they just don't match the spec's exact shape yet. Ordered by user-visible impact.

1. **`GET /maintenance-requests/{id}` detail** — spec expects `timeline[]`, `activeProposal`, `proposalHistory`, `resolution`, `photos[]`, `comments[]` inlined. Timeline events are being written (Phase 2); not yet assembled into the response. Request detail currently returns the raw entity with `relations: ['unit', 'unit.building', 'tenant', 'comments', 'comments.author']`. Wiring the detail DTO is ~2 hours.

2. **`GET /buildings/{id}.stats.monthlyExpenses`** — stubbed at `0`. Needs one grouped query (or delegate to `ExpensesService.getSummariesByBuildings`). ~30 min. Blocked only by avoiding a circular module import (`BuildingsModule → ExpensesModule`).

3. **`GET /expenses/summary.deltaVsPreviousPeriod`** — not implemented. Spec defines it as % change vs. same-length preceding period.

4. **`GET /portfolio/dashboard.netIncomeDeltaPct`** — same kind of delta math as #3.

5. **`POST /announcements` audience DTO** — spec wants `{ audience: { type: 'all' \| 'units', unitIds? } }`. Current DTO accepts flat `unitIds[]` + `tenantIds[]`. Server-side logic already handles both modes; the DTO rename is ~15 min.

6. **Notifications `readAt` column** — synthesized from `createdAt` when `read=true`. A real `read_at timestamp` column would need a migration + shape patch.

7. **Cursor pagination** — offset pagination used throughout. Spec requests cursor for `requests`/`announcements`/`notifications`. Mostly cosmetic at current scale.

8. **Duplicate-request detection (EDGE-17)** — `POST /maintenance-requests` body has `force?: boolean` in the spec. Server-side duplicate check isn't implemented; `force` is accepted but ignored.

9. **Emergency-push bypass** — spec says `announcement.type = 'emergency'` should push regardless of tenant `notificationPrefs.pushEnabled = false`. Current listener respects prefs for all types.

10. **File rename noise** — Phase 2 plan called for renaming `requests.*` files to `maintenance-requests.*`. HTTP path + class name were renamed; filesystem names kept.

### Audit residuals (low priority)

From [BACKEND_AUDIT_REPORT.md](BACKEND_AUDIT_REPORT.md) section 6 — all intentional deferrals:

- `BuildingsController.findAll` branches on role inside the controller (M2)
- Magic numbers scattered (bcrypt cost, invite TTL, search limit) — M14
- No `ClassSerializerInterceptor` globally — covered by `TransformInterceptor` calling `instanceToPlain` since Phase 0 (effectively closed)
- `RequestsService` >500 LOC (M11) — could split into `ScheduleProposalsService` + `RequestSignoffService`

---

## Further reading

- [README.md](README.md) — quick setup
- [NESTJS_GUIDE.md](NESTJS_GUIDE.md) — NestJS concepts primer
- [BACKEND_AUDIT_REPORT.md](BACKEND_AUDIT_REPORT.md) — the audit that shaped this codebase
- [src/migrations/](src/migrations/) — authoritative schema history
- [openapi.generated.json](openapi.generated.json) — live spec from decorators (regenerate via `npm run openapi:dump`)
