# Habitare Backend — Audit Report

## 1. Executive summary

**Scope reviewed.** NestJS 11.0.1 / TypeORM 0.3.28 / Postgres backend at `/Users/carolelsouki/tenant-landlord-app/server`. 10 feature modules, 10 controllers, 14 services, 14 TypeORM entities, 22 DTOs, ~4,700 LOC. Tests: 2 unit specs (1 introduced during this session), 2 e2e specs (1 introduced, 1 dead). No migration system — schema is driven by TypeORM `synchronize: true` outside production.

**Top 5 critical issues.**
1. **JWT secret has a hardcoded fallback `'change-me-in-production'`** in two places — if `JWT_SECRET` is unset, anyone can forge admin tokens.
2. **Tenancy leak on resource-by-id reads** — `GET /buildings/:id`, `GET /requests/:id`, `GET /requests/:id/photo-urls`, plus several nested request routes have no `@Roles()` and no service-level scope check; any authenticated user can fetch any resource by UUID.
3. **File uploads have no byte-size limit** — every `FilesInterceptor`/`FileInterceptor` uses `memoryStorage()` with no `limits.fileSize`. Trivial memory-exhaustion DoS.
4. **`synchronize: true` wherever `NODE_ENV !== 'production'`** and no `migrations/` directory — one bad entity change drops columns/tables on dev, staging, and any env where the env var drifts.
5. **`app.enableCors()` with no config** — allows any origin, and combined with bearer-auth-in-header means tokens are exfiltrable from any attacker-controlled page that can coerce a logged-in browser.

**Overall health verdict: needs structural work before ship.** Core domain logic is reasonable and the module layout is clean, but the authorization surface is thin (many routes lean on downstream services that don't actually check tenancy), there is no transaction discipline for multi-step writes, and the DB is essentially unindexed with no migration trail. The app will run — it will not survive a penetration test or a moderate load test.

**Effort estimate to close 🔴 + 🟠 findings: ~3–4 focused engineer-weeks.** About a week on auth/tenancy (items 1, 2, 6, 7, 8, 11, 12), a week on persistence (synchronize/migrations, indexes, unique constraints, transactions, orphan FK cleanup), and 1–2 weeks on uploads, rate limiting, logging/observability, and the test harness.

---

## 2. Strengths

- **Module layout is clean.** One module per aggregate (auth, users, buildings, requests, expenses, announcements, notifications, invitations, admin, owner). No cross-module repository injection. The one `forwardRef` between `BuildingsModule` and `UsersModule` is the only structural cycle.
- **Global `ValidationPipe` with `whitelist: true, forbidNonWhitelisted: true, transform: true`** ([`main.ts:13-19`](src/main.ts#L13-L19)). Unknown fields are stripped and type coercion is automatic — this eliminates a whole class of mass-assignment bugs.
- **`JwtStrategy.validate` re-fetches the user from the DB on every request** ([`src/modules/auth/strategies/jwt.strategy.ts:26-32`](src/modules/auth/strategies/jwt.strategy.ts#L26-L32)). Role changes take effect immediately; a forged claim can't override DB state.
- **Password handling follows the right shape:** bcrypt everywhere ([`auth.service.ts:41,58,91`](src/modules/auth/auth.service.ts), [`admin.service.ts:30,55`](src/modules/admin/admin.service.ts#L30)), never stored plaintext, `AdminService.updateUser` re-hashes on change ([`admin.service.ts:54-56`](src/modules/admin/admin.service.ts#L54-L56)), `generateTokensWithUser` strips password before returning ([`auth.service.ts:167`](src/modules/auth/auth.service.ts#L167)).
- **Event-driven notifications decouple state changes cleanly** — all request/schedule/announcement lifecycle events are emitted via `EventEmitter2` and consumed in `NotificationsService` via `@OnEvent` listeners ([`notifications.service.ts:45-228`](src/modules/notifications/notifications.service.ts#L45-L228)).
- **`HttpExceptionFilter` distinguishes 4xx vs 5xx** and only logs stack traces for 5xx ([`http-exception.filter.ts:50-59`](src/common/filters/http-exception.filter.ts#L50-L59)); class-validator array messages are surfaced in an `errors[]` field rather than collapsed.
- **`LoggingInterceptor` logs method / URL / user / IP but NOT request body** ([`logging.interceptor.ts:24-26`](src/common/interceptors/logging.interceptor.ts#L24-L26)) — passwords and tokens never hit the log pipeline.
- **Service methods consistently throw NestJS HTTP exceptions** (`NotFoundException`, `ForbiddenException`, `BadRequestException`) rather than bare `Error` — with one exception noted below.

---

## 3. Critical findings (🔴)

### C1. JWT secret has a weak hardcoded fallback

- **Location:** [`src/config/jwt.config.ts:5`](src/config/jwt.config.ts#L5), [`src/modules/auth/strategies/jwt.strategy.ts:22`](src/modules/auth/strategies/jwt.strategy.ts#L22)
- **Finding:** Both `configService.get<string>('JWT_SECRET', 'change-me-in-production')` calls fall back to the literal string `'change-me-in-production'` if the env var is missing.
- **Risk:** If `JWT_SECRET` is ever unset in any environment (missed env, container boot order, secret-manager outage), the app silently boots with a publicly-known signing secret. Anyone can forge a token with any `sub`/`role` and access everything, including SUPER_ADMIN routes.
- **Fix:** Throw on startup if `JWT_SECRET` is unset. Remove the second argument to `configService.get`; assert `if (!secret) throw new Error('JWT_SECRET must be set')`.

### C2. Tenancy leak on resource-by-id reads

- **Location:** [`src/modules/buildings/buildings.controller.ts:43-46`](src/modules/buildings/buildings.controller.ts#L43-L46) and [`buildings.service.ts:60-69`](src/modules/buildings/buildings.service.ts#L60-L69); [`src/modules/requests/requests.controller.ts:53-56,70-101,121-127,157-230`](src/modules/requests/requests.controller.ts#L53-L56); [`requests.service.ts:146-155`](src/modules/requests/requests.service.ts#L146-L155)
- **Finding:** The controller class has `@UseGuards(JwtAuthGuard, RolesGuard)`, but per [`roles.guard.ts:14-17`](src/common/guards/roles.guard.ts#L14-L17) `RolesGuard` returns `true` when no `@Roles()` metadata is present. That means every method WITHOUT `@Roles()` is open to any authenticated user. On the service side, `BuildingsService.findById` and `RequestsService.findById` do a plain `findOne({ where: { id }, relations: [...] })` with no scope check. Combined: any logged-in user (tenant of a different building, unaffiliated maintainer) can read any building, request, attached photos, sign-off details, and sign-off PDFs by UUID.
- **Risk:** Full read-access tenancy breach. `GET /requests/:id` returns comments, photos, schedule proposals, and tenant PII; `GET /buildings/:id` returns the full unit/tenant tree. A malicious tenant who guesses or enumerates UUIDs (or leaks one from a URL shared out-of-band) reads everyone's data.
- **Fix:** Add explicit `@Roles()` + scope arguments to every read endpoint AND push the scope check into the service. The service method should take `user: User` and join on `tenantId = user.id`, `building.ownerId = user.id`, or `building.maintainerId = user.id` before returning the entity. Return 404 (not 403) on out-of-scope to avoid confirming existence.

### C3. File uploads have no size limit

- **Location:** [`src/modules/requests/requests.controller.ts:39,60,204`](src/modules/requests/requests.controller.ts#L39); [`src/modules/expenses/expenses.controller.ts`](src/modules/expenses/expenses.controller.ts)
- **Finding:** Every `FilesInterceptor('…', N, { storage: memoryStorage() })` omits `limits: { fileSize: … }`. Multer loads the entire file into the Node heap before any handler runs.
- **Risk:** A single authenticated tenant can upload a multi-GB file via `POST /requests` or `PATCH /requests/:id/status`, crashing the process with OOM. Ten concurrent uploaders take down the API. MIME type is also unchecked except a spot check for PDFs in the resolution flow ([`requests.service.ts:179`](src/modules/requests/requests.service.ts#L179)).
- **Fix:** Add `limits: { fileSize: 10 * 1024 * 1024 }` to every interceptor config; add a file-type allow-list (`image/jpeg`, `image/png`, `application/pdf`) checked against `mimetype` AND file magic bytes for anything high-risk; consider switching to `diskStorage` so large uploads don't touch heap.

### C4. `synchronize: true` outside production; no migration system

- **Location:** [`src/config/database.config.ts:14`](src/config/database.config.ts#L14); no `src/migrations/` directory exists.
- **Finding:** `synchronize: configService.get<string>('NODE_ENV') !== 'production'` — so every non-prod boot diffs the entity decorators against the live DB and mutates the schema to match. If `NODE_ENV` is unset (very common misconfig), `synchronize` is ON. No migration history exists.
- **Risk:** (a) Schema drift between environments becomes invisible. (b) A commit that renames or drops a column silently destroys data on the next boot. (c) There is no record of what production schema looks like — reproducing an incident locally requires eyeballing decorators.
- **Fix:** Set `synchronize: false` unconditionally. Introduce TypeORM migrations (`typeorm migration:create` / `migration:generate`). Add a `migrations` TypeORM config pointing at a new `src/migrations/` dir. Gate CI on `migration:run` against a clean DB.

### C5. CORS wide open

- **Location:** [`src/main.ts:24`](src/main.ts#L24)
- **Finding:** `app.enableCors()` with no arguments allows any `Origin` to make authenticated requests. With bearer tokens carried in `Authorization` headers rather than cookies, the immediate CSRF surface is lower than it looks — but combined with any XSS in a user-facing admin surface, or with a browser-based client that stores the token in `localStorage`, a malicious origin trivially reads the token on page load and exfiltrates user data via JSON.
- **Risk:** Cross-origin data theft; makes any browser-side XSS catastrophic.
- **Fix:** Pass an explicit `origin` allow-list and `credentials: false` (or `true` if you move to httpOnly cookies): `app.enableCors({ origin: configService.get('CORS_ORIGINS').split(','), credentials: true })`.

---

## 4. High findings (🟠)

### H1. Invitation tokens stored in plaintext

- **Location:** [`src/modules/invitations/invitations.service.ts:136,221`](src/modules/invitations/invitations.service.ts#L136); [`invitation.entity.ts`](src/modules/invitations/entities/invitation.entity.ts) `token: string` column
- **Finding:** `randomBytes(32).toString('hex')` produces sufficient entropy, but the token is saved verbatim and `validateToken` queries `where: { token }` ([`invitations.service.ts:150-154`](src/modules/invitations/invitations.service.ts#L150-L154)).
- **Risk:** A DB leak (backup, read-replica breach, SQL injection from a future bug) exposes every outstanding invitation — attacker directly accepts them to create tenant/maintainer/owner accounts on any building.
- **Fix:** Store `token_hash` (SHA-256 of the raw token) only; send raw token in email; look up by hash on accept. Strip the raw token from logs.

### H2. Deactivated users keep working tokens

- **Location:** [`src/modules/auth/strategies/jwt.strategy.ts:26-32`](src/modules/auth/strategies/jwt.strategy.ts#L26-L32)
- **Finding:** `validate()` checks `if (!user)` but not `if (!user.isActive)`. `AuthService.refreshToken` ([`auth.service.ts:153-157`](src/modules/auth/auth.service.ts#L153-L157)) does check `isActive` — inconsistent. A deactivated user keeps reading data until their access token expires (1h currently).
- **Risk:** Offboarding a tenant/maintainer/landlord does not immediately revoke access.
- **Fix:** Add `if (!user || !user.isActive) throw new UnauthorizedException()` in the strategy.

### H3. No rate limiting or brute-force protection on login

- **Location:** [`auth.service.ts:125-144`](src/modules/auth/auth.service.ts#L125-L144); `package.json` (no `@nestjs/throttler`)
- **Finding:** `login` accepts unlimited attempts per email per IP. No lockout counter on User, no Throttler module, no captcha.
- **Risk:** Credential-stuffing attackers enumerate passwords at full wire speed.
- **Fix:** Install `@nestjs/throttler`, apply at minimum on `/auth/login`, `/auth/refresh`, `/auth/seed`, `/auth/invite/:token`; add `failedLoginAttempts` + `lockedUntil` columns and return 423 after N fails in a window.

### H4. Helmet not installed; baseline HTTP hardening absent

- **Location:** [`main.ts`](src/main.ts); `package.json`
- **Finding:** No `helmet`, no CSP, no `X-Content-Type-Options`, no `X-Frame-Options`. File-download routes (`/requests/:id/photos/:index`, `/requests/:id/signoff/pdf`) serve user-supplied content with `Content-Disposition: inline`.
- **Risk:** Stored XSS via an uploaded SVG/HTML disguised as JPEG; MIME sniffing attacks on PDFs.
- **Fix:** Install `helmet` and register globally; serve user-supplied files with `Content-Disposition: attachment` unless a specific inline preview is needed; always set `X-Content-Type-Options: nosniff`.

### H5. Refresh tokens are never invalidated

- **Location:** [`auth.service.ts:146-162`](src/modules/auth/auth.service.ts#L146-L162)
- **Finding:** `refreshToken()` issues a new access+refresh pair from an old refresh token without marking the old one revoked. A stolen refresh token grants indefinite access, even after password change, because no token↔user ownership record is tracked.
- **Risk:** Session hijacking is permanent once a refresh token is stolen.
- **Fix:** Either (a) introduce a `refresh_tokens` table keyed by a per-device jti, mark-rotated on use, invalidate-on-logout; or (b) drop refresh tokens in favor of short-lived access tokens + a dedicated re-auth flow.

### H6. Seed endpoint race condition

- **Location:** [`auth.service.ts:29-49`](src/modules/auth/auth.service.ts#L29-L49)
- **Finding:** The "create super admin only if none exists" check is a read-then-write with no transaction and no DB-level constraint. Two concurrent `POST /auth/seed` calls can both pass the check and both create SUPER_ADMIN rows.
- **Risk:** Multiple super admins provisioned by anyone with network access before the first seed completes.
- **Fix:** Either (a) wrap in a SERIALIZABLE transaction, (b) add a partial unique index `CREATE UNIQUE INDEX one_super_admin ON users (role) WHERE role = 'SUPER_ADMIN'`, or (c) remove the endpoint entirely and bootstrap via a migration/CLI command.

### H7. No transactions on multi-step writes

- **Location (pattern):** [`requests.service.ts:46-83`](src/modules/requests/requests.service.ts#L46-L83) (`create`), [`requests.service.ts:157-240`](src/modules/requests/requests.service.ts#L157-L240) (`updateStatus`), [`requests.service.ts:244-340`](src/modules/requests/requests.service.ts#L244-L340) (`proposeSchedule` and `counterProposeSchedule`), [`auth.service.ts:83-123`](src/modules/auth/auth.service.ts#L83-L123) (`register` — user create + building assign + invitation mark-used)
- **Finding:** Every multi-step write is a sequence of independent `save()` calls with external side effects (S3 uploads, email) interleaved. Zero uses of `manager.transaction(...)` anywhere in the codebase.
- **Risk:** Partial failures leave the DB in impossible states: a maintenance request with no photo references but photos in S3; a counter-propose that marks the previous proposal `countered` but crashes before inserting the new one (request now has zero pending proposals); a `register` that creates a user but fails to assign a unit (user exists, invitation consumed, no unit).
- **Fix:** Wrap each multi-step write in `dataSource.transaction(async (manager) => { … })` with the S3 upload done first (transactional outbox pattern is even safer: enqueue an S3 upload job, commit DB row referencing a pending attachment id, worker uploads and marks it ready).

### H8. No DB-level "one pending schedule proposal per request" invariant

- **Location:** [`schedule-proposal.entity.ts`](src/modules/requests/entities/schedule-proposal.entity.ts); [`requests.service.ts:244-340`](src/modules/requests/requests.service.ts#L244-L340)
- **Finding:** `proposeSchedule` and `counterProposeSchedule` try to flip the previous pending proposal to COUNTER_PROPOSED then insert a new one. With no partial unique index, two concurrent proposals can both succeed, leaving two rows with `status = PENDING`.
- **Risk:** UI shows two active proposals; accepting one doesn't resolve the other; tenant and maintainer can diverge on what "the" scheduled time is.
- **Fix:** `CREATE UNIQUE INDEX schedule_proposals_one_pending ON schedule_proposals(request_id) WHERE status = 'PENDING'`. Combined with H7 (transactions), the invariant holds at all read-consistency levels.

### H9. `device_tokens.token` not unique

- **Location:** [`src/modules/notifications/entities/device-token.entity.ts:24-25`](src/modules/notifications/entities/device-token.entity.ts#L24-L25)
- **Finding:** The `token` column has no `unique: true` constraint. The same FCM/APNS token can be registered N times across users. There is no registration endpoint exposed today, but the entity shape implies duplicates are possible on device migration.
- **Risk:** Push notifications duplicate or fan out to wrong users after a device changes hands.
- **Fix:** Add `@Column({ unique: true })` on `token` plus a migration; in the register flow, upsert by token (transfer association to the new user if needed).

### H10. No onDelete rules on foreign keys → orphan records

- **Location:** [`maintenance-request.entity.ts`](src/modules/requests/entities/maintenance-request.entity.ts); [`request-comment.entity.ts`](src/modules/requests/entities/request-comment.entity.ts); [`resolution-signoff.entity.ts`](src/modules/requests/entities/resolution-signoff.entity.ts); [`schedule-proposal.entity.ts`](src/modules/requests/entities/schedule-proposal.entity.ts); [`announcement.entity.ts`](src/modules/announcements/entities/announcement.entity.ts); [`expense.entity.ts`](src/modules/expenses/entities/expense.entity.ts); [`building.entity.ts`](src/modules/buildings/entities/building.entity.ts)
- **Finding:** Only `UnitTenant` has any `onDelete` directive. Everything else relies on Postgres default `NO ACTION`, so deleting a user, building, or unit with dependent rows throws a constraint error at runtime — or, if no rows exist when the dev does the delete, succeeds and leaves dangling references once child rows are re-added.
- **Risk:** (a) Delete operations throw opaque 500s. (b) Soft problems hide: a building deleted without its expenses means the expense's `building_id` now points at nothing, breaking any join-based listing. Also blocks implementing soft-delete cleanly later.
- **Fix:** Decide per relation: cascade (delete request → delete comments, signoff, proposals, photos), restrict (cannot delete building while expenses exist), or set-null (maintainer leaves → building.maintainerId null). Encode as `onDelete` in every `@ManyToOne`.

### H11. N+1 queries + cartesian fan-out in building lists

- **Location:** [`buildings.service.ts:40-58`](src/modules/buildings/buildings.service.ts#L40-L58); [`owner.service.ts:12-61`](src/modules/owner/owner.service.ts); [`requests.service.ts:108-144`](src/modules/requests/requests.service.ts#L108-L144)
- **Finding:** `findAllByOwner/Maintainer/findAll` eagerly load `units.unitTenants.tenant` — a three-level join that produces one row per (unit × tenant) pair. `OwnerService.getDashboard` loops over those buildings calling `expensesService.getSummaryByBuilding(id)` per iteration.
- **Risk:** Dashboards degrade linearly with portfolio size; a landlord with 100 buildings triggers 101 expense-summary queries plus a result set on the order of (buildings × units × tenants) rows. At a few hundred units per landlord, the endpoint times out.
- **Fix:** Replace eager joins with explicit `QueryBuilder` using `leftJoin` + `loadRelationCountAndMap` for counts; in `OwnerService.getDashboard`, issue a single grouped query (`SELECT building_id, SUM(amount), COUNT(*) FROM expenses WHERE building_id IN (...) GROUP BY building_id`) instead of N per-building calls.

### H12. No pagination on list endpoints

- **Location:** [`requests.service.ts:108-144`](src/modules/requests/requests.service.ts#L108-L144), [`announcements.service.ts:107`](src/modules/announcements/announcements.service.ts), [`buildings.service.ts:54-58`](src/modules/buildings/buildings.service.ts#L54-L58), [`expenses.service.ts:53-59`](src/modules/expenses/expenses.service.ts), [`users.service.ts:42-56`](src/modules/users/users.service.ts#L42-L56) (hardcoded `limit(20)` with no cursor)
- **Finding:** Only `NotificationsService.findByUser` paginates. Everything else returns the entire result set.
- **Risk:** At moderate scale (a few thousand requests per building), list endpoints hit response-size limits and serialization timeouts.
- **Fix:** Accept `page`/`limit` or `cursor`/`limit` query params with a cap (e.g., max 100), enforce in DTOs, plumb to `findAndCount`/QueryBuilder.

### H13. Missing indexes on high-traffic WHERE clauses

- **Location (pattern):** every `@Column` that appears in a `where` without an `@Index`. Concrete hot paths:
  - `notifications.user_id` + `created_at DESC` ([`notifications.service.ts:22-26`](src/modules/notifications/notifications.service.ts#L22-L26))
  - `maintenance_requests.tenant_id` ([`requests.service.ts:110`](src/modules/requests/requests.service.ts#L110))
  - `maintenance_requests.unit_id` (role-scoped list, [`requests.service.ts:124,137`](src/modules/requests/requests.service.ts#L124))
  - `unit_tenants.unit_id` (tenancy lookups)
- **Finding:** Grep shows zero `@Index(...)` decorators in the entity tree. Postgres falls back to sequential scans.
- **Risk:** Feed queries become table scans at low data volumes.
- **Fix:** Add `@Index()` on each FK used in reads; compound `@Index(['user_id', 'created_at'])` on notifications; partial index for "unread" if you add a `readAt` null check.

### H14. `any` pervasive in event payloads and DTOs

- **Location:** [`notifications.service.ts:48,66,81,95,121,137,172,187,201`](src/modules/notifications/notifications.service.ts) (`payload: { request: any; … }`); [`create-request.dto.ts:23`](src/modules/requests/dto/create-request.dto.ts#L23) (`photos?: any`); [`update-request-status.dto.ts`](src/modules/requests/dto/update-request-status.dto.ts); [`create-expense.dto.ts`](src/modules/expenses/dto/create-expense.dto.ts); [`admin.service.ts:58,84,108`](src/modules/admin/admin.service.ts#L58) (`dto as any`); [`auth.service.ts:180`](src/modules/auth/auth.service.ts#L180) (JWT expires cast)
- **Finding:** Event payloads are untyped; DTO fields for multipart files are `any`; `as any` appears in admin and auth flows.
- **Risk:** Compiler can't catch breaking changes in event shapes. A downstream listener that reads `payload.request.nonexistent` silently fails at runtime; the emitter never knows.
- **Fix:** Define typed event classes (`class RequestCreatedEvent { request: MaintenanceRequest; building: Building }`) and `emit('request.created', new RequestCreatedEvent(...))`; use `Express.Multer.File` typing on uploaded-file fields.

---

## 5. Medium findings (🟡)

### M1. `NotificationsService.markAsRead` throws bare `Error`

[`notifications.service.ts:37-38`](src/modules/notifications/notifications.service.ts#L37-L38) uses `throw new Error('Notification not found')` which the HttpExceptionFilter catches as a generic 500. Should be `NotFoundException`. (Note: the preceding `where: { id, userId }` does correctly scope to the caller — not a tenancy bug, only an HTTP-status bug.)

### M2. BuildingsController has business logic in the controller

[`buildings.controller.ts:29-41`](src/modules/buildings/buildings.controller.ts#L29-L41) branches on `user.role` to decide which service method to call. Same pattern in [`announcements.controller.ts`](src/modules/announcements/announcements.controller.ts) and [`requests.service.ts:108-144`](src/modules/requests/requests.service.ts#L108-L144) (role branching INSIDE the service, which is acceptable — but the controller-side branching in buildings should move down). Fix: one `BuildingsService.findAllForUser(user)` method that handles the dispatch.

### M3. `simple-array` columns for file references

[`maintenance-request.entity.ts:71`](src/modules/requests/entities/maintenance-request.entity.ts#L71) (`photoPaths`), [`resolution-signoff.entity.ts:41,44`](src/modules/requests/entities/resolution-signoff.entity.ts#L41) (`attachmentPaths`) store arrays of S3 keys as a delimited string. Concurrent updates overwrite each other; there's no per-file metadata (size, mime, uploader, uploaded-at); no way to reference a single photo from another table (e.g., a flagged-photo feature). Fix: move to a generic `attachments(id, entity_type, entity_id, s3_key, filename, content_type, size_bytes, created_at)` table.

### M4. No soft-delete on audit-critical records

Expenses, resolution sign-offs, and maintenance requests are all hard-deletable. Expenses are financial evidence; sign-offs are legal proof of work completion. Fix: add `@DeleteDateColumn` and use `repo.softRemove` / `softDelete`; keep a `deleted_at IS NULL` predicate in all list queries.

### M5. `UnitTenant` has no "one active tenancy per unit" constraint

[`unit-tenant.entity.ts:14`](src/modules/buildings/entities/unit-tenant.entity.ts#L14) uses `@Unique(['unitId', 'tenantId'])` which prevents duplicate (unit, tenant) pairs but not two simultaneously-active tenants on one unit. Fix: partial unique index `CREATE UNIQUE INDEX one_active_tenant_per_unit ON unit_tenants(unit_id) WHERE is_primary = true` (or similar active-flag), and wrap assignments in a transaction.

### M6. Dead e2e test

[`test/app.e2e-spec.ts`](test/app.e2e-spec.ts) expects `GET /` to return `Hello World!`, but there is no `AppController` in the codebase ([`app.module.ts`](src/app.module.ts) imports feature modules only). The test would fail if run. Fix: delete it or replace it with a health-check endpoint.

### M7. Zero integration tests for the schedule-proposal state machine

The propose → counter-propose → accept flow is the most stateful part of the app and has the most ways to fail (concurrent flips, wrong-party-acting, already-accepted). No tests exist for it. Fix: a test suite that drives the state machine end-to-end against a real DB.

### M8. No `ClassSerializerInterceptor` globally

`@Exclude()` on `User.password` ([`user.entity.ts:22-23`](src/modules/users/entities/user.entity.ts#L22-L23)) is a no-op until `ClassSerializerInterceptor` is registered. The codebase defends by manually destructuring `{ password: _, ...rest }` in every place a user is returned ([`auth.service.ts:167`](src/modules/auth/auth.service.ts#L167), [`admin.service.ts:38,44,49,59`](src/modules/admin/admin.service.ts#L38)) — works, but one forgotten destructure leaks the hash. Fix: register `ClassSerializerInterceptor` globally (conflicts minimally with the existing `TransformInterceptor` if wrapped properly).

### M9. Invitation expiry uses naive `<` comparison across unknown TZ

[`invitations.service.ts:164`](src/modules/invitations/invitations.service.ts#L164) does `invitation.expiresAt < new Date()`. If Postgres stores as `timestamp without time zone` and server and DB differ, boundaries skew. Fix: use `timestamptz` in all time columns; consistently use UTC on write.

### M10. `null as any` workaround in "pending invitation" lookup

[`invitations.service.ts:205`](src/modules/invitations/invitations.service.ts#L205) does `where: { email, usedAt: null as any }`. TypeORM has an official `IsNull()` helper. Fix: `where: { email, usedAt: IsNull() }`.

### M11. `RequestsService` is 484 LOC doing request CRUD + photos + scheduling + comments + sign-off

Split candidates: `ScheduleProposalsService` owns propose/counter/accept; `RequestSignoffService` owns signoff + PDF + sign upload; `RequestsService` keeps create/list/findById/updateStatus. Today it's readable but any change has broad blast radius.

### M12. File name sanitization

`path.extname(file.originalname)` is used to build S3 keys ([`requests.service.ts:68-69,187`](src/modules/requests/requests.service.ts#L68-L69)). Combined with a UUID-named object the path itself is safe, but the sign-off download sets `Content-Disposition: filename="${s3Key.split('/').pop()}"` ([`requests.controller.ts:98,197,227`](src/modules/requests/requests.controller.ts#L98)), which echoes the extension to the client without escaping. Low exploit surface but a future refactor using the original filename directly would be dangerous. Fix: hash or sanitize via a library; strip anything non-alphanumeric/hyphen/underscore before using in headers.

### M13. Event-emitter errors are fire-and-forget

`this.eventEmitter.emit(...)` isn't awaited anywhere. If a `@OnEvent` listener rejects (e.g., push-notification service throws), the originating write has already committed and the error is invisible. [`push-notification.service.ts`](src/modules/notifications/push-notification.service.ts) swallows in `.catch(logger.error)`. Fix: either accept this (notifications are advisory) and standardize the pattern with a single "fire-and-log" helper, or use `emitAsync` and await critical listeners. At minimum, surface push failures to an error-budget monitor.

### M14. Magic numbers scattered

Bcrypt cost `10` ([`auth.service.ts:41,58,91`](src/modules/auth/auth.service.ts)), invitation TTL `48` ([`invitations.service.ts:20`](src/modules/invitations/invitations.service.ts#L20)), tenant search hard cap `20` ([`users.service.ts:55`](src/modules/users/users.service.ts#L55)), presigned URL TTL `3600` ([`s3.service.ts`](src/common/services/s3.service.ts)), no max-upload count harmonized. Fix: pull into `src/config/` as `bcrypt.config.ts`, `invitations.config.ts`, etc., read via `ConfigService`.

### M15. `@Global()` on S3Module

[`src/common/services/s3.module.ts`](src/common/services/s3.module.ts) marks itself global, which is fine for infra shared everywhere, but it hides the dep graph. Either fully commit (also make `EmailService` and `PushNotificationService` globals if they are truly cross-cutting) or remove `@Global` and import explicitly.

---

## 6. Low findings (🟢)

- Inconsistent naming: `findAll` vs `list`, `findOne` vs `findById`, `searchTenants` vs list+filter. One pass with a rename should standardize.
- `console.warn` in [`src/config/firebase.config.ts`](src/config/firebase.config.ts) — should use `Logger`.
- `cast as any` on JWT expiry options: [`jwt.config.ts:7`](src/config/jwt.config.ts#L7), [`auth.service.ts:180`](src/modules/auth/auth.service.ts#L180). `StringValue` from `ms` package or a typed wrapper would remove the cast.
- `limits.fileSize` aside, no `maxCount` check on the `sign-off` one-file interceptor would catch an empty array.
- `UpdateDateColumn` missing on `RequestComment`, `AnnouncementRecipient`, `DeviceToken`, `Notification`. Only relevant if they're ever mutated in place.
- `forwardRef` between `BuildingsModule` and `UsersModule` — functional, but a sign the module boundary is slightly off. Could resolve by moving the shared user-lookup helper into a small `UsersCoreModule`.
- No OpenAPI/Swagger decorators on most controllers. Swagger module was wired in this session; DTOs need `@ApiProperty` (the Nest CLI plugin is now enabled, so this happens automatically on rebuild) but responses still have no declared shape.
- `email` column on `User` is indexed implicitly by `unique: true`, which is correct, but `isActive` and `role` — both queried in `findByRole` and `searchTenants` — are not indexed.
- `AdminUpdateUserDto` accepts `role?: Role` including `SUPER_ADMIN`. Intended for admins but worth noting: any super-admin can promote anyone. If you want to forbid that, validate against a narrower enum.
- `test/jest-e2e.json` has no per-test-DB setup; any future e2e that touches real persistence will collide with dev data.
- No `.prettierrc` configured visible in the audit — code is formatted but not enforced; a `lint:check` step is configured though.

---

## 7. Cross-cutting observations

- **Tenancy is enforced by downstream services, not guards.** The combination of "class-level `@UseGuards(JwtAuthGuard, RolesGuard)` + per-method `@Roles()`" is only as strong as the service code below it. Wherever a method is missing `@Roles()` (findings C2), the service must scope-check, and today most `findById` methods don't. The right structural move is a `TenancyGuard` or service-layer helper `assertCanAccess(user, resource)` that every read/write method calls — not a per-endpoint judgment.
- **No transaction discipline anywhere.** Zero uses of `manager.transaction(...)` across the service layer (H7). Every multi-step write is vulnerable to partial failure. This is the single largest piece of structural debt after tenancy.
- **No migration trail.** (C4) Combined with `synchronize: true`, the DB schema is whatever the last boot decided. No team can run the app safely in production without fixing this first.
- **Observability is one-sided.** Inbound HTTP is logged well (interceptor); outbound side effects (S3, SES, Firebase) have inconsistent error surfacing — some throw, some `.catch(logger.error)` and continue. Pick one contract: fail loudly everywhere, or queue failures into a retry store.
- **Tests barely exist.** Two unit specs (both from this session), two e2e specs (one dead). The state machine with the most bug potential (schedule proposals) is completely uncovered. Any refactor is a leap of faith.
- **Event payloads are untyped.** (H14 extended) Today's producers and consumers happen to agree on shape; a field rename will silently break every listener.

---

## 8. Suggested execution order

### Batch 1 — Security remediation (blocking, ~1 week)
Do these together in one security-focused branch:
1. **C1** — JWT secret fallback (5 min).
2. **C5** — CORS allow-list (15 min).
3. **C3** — `limits.fileSize` on every interceptor + MIME allow-list (1 day, touches 3 controllers + test fixtures).
4. **H2** — `isActive` check in JwtStrategy (5 min).
5. **H3** — `@nestjs/throttler` on auth endpoints (half day).
6. **H4** — `helmet` + `Content-Disposition: attachment` on file downloads (half day).
7. **H1** — Hash invitation tokens (half day, touches email service + accept flow).
8. **H6** — Seed endpoint race (partial unique index or remove endpoint; half day).

### Batch 2 — Tenancy isolation (blocking, ~3 days)
One branch, one pattern, one reviewer:
9. **C2** — Audit every controller method; every read/write that accepts a UUID must either have `@Roles(...)` AND pass the user into the service, AND the service must `where` on scope. Produce a `TenancyHelper` utility and use it uniformly.
10. Add an e2e test fixture "user A tries to read user B's resource → 404" for at least `GET /requests/:id`, `GET /buildings/:id`, `GET /expenses/:id`, `GET /notifications/:id`.

### Batch 3 — Persistence foundation (blocking-ish, ~1 week)
Isolated from Batches 1–2; touches the DB:
11. **C4** — Flip `synchronize: false`; write a baseline migration reflecting current entities; wire migration CI.
12. **H10** — Add `onDelete` to every `@ManyToOne`; decide cascade vs restrict vs set-null per relation.
13. **H8** — Partial unique index on schedule proposals.
14. **H9** — Unique on `device_tokens.token`.
15. **H13** — `@Index` on hot FKs.
16. **M5** — Partial unique index on unit tenancy.

### Batch 4 — Transactions + error handling (~4 days)
Can be concurrent with Batch 3 if the lock-ordering is right:
17. **H7** — Wrap multi-step writes in `dataSource.transaction`. Priority: `register`, `requests.create`, `requests.updateStatus` (resolved path), `proposeSchedule`, `counterProposeSchedule`.
18. **M1** — Replace bare `Error` with `NotFoundException` in notifications.
19. **M13** — Standardize event-emitter error handling (fire-and-log helper OR awaitable emit).

### Batch 5 — Performance (~3 days, non-blocking)
20. **H11** — Rewrite building list queries with `QueryBuilder`; batched expense summary in `OwnerService.getDashboard`.
21. **H12** — Pagination on all list endpoints (DTO + service + controller).
22. **M3** — Attachments table + migration (touches requests + expenses).

### Batch 6 — Test harness (~3 days)
23. Set up a Dockerized test Postgres for e2e; one fixture-builder per module.
24. **M7** — Integration test for propose → counter → accept flow.
25. **M6** — Delete the dead `app.e2e-spec.ts`; replace with a health endpoint test.
26. Tenancy-isolation integration test from Batch 2 lands here.

### Scope/product questions for you before coding
- **Refresh-token rotation (H5).** Mobile apps are stateful; dropping refresh tokens entirely means more logouts. Do you want a device-scoped `refresh_tokens` table (more work, stronger revocation) or to accept indefinite reuse and document it as a risk?
- **Admin bootstrap (H6).** Should `POST /auth/seed` exist at all, or should the first admin be created by a migration/CLI? Keeping a public endpoint even behind a "once only" check is a standing attack surface.
- **File serving strategy.** Download endpoints currently stream from S3 through the app. Presigned URLs (already implemented in `S3Service`) offload that bandwidth — but require the frontend to follow the URL directly. Which model do you want for photos vs. PDFs?
- **Soft-delete policy (M4).** Are expenses and sign-offs legally immutable, or do you want admins to be able to amend them? The answer drives whether soft-delete is enough or you also need an audit-log table.
- **Admin role scope (low).** Should `AdminUpdateUserDto` allow promotion to `SUPER_ADMIN`, or is that a manual DB-level action?
