# Habitare API: Security and Quality Review

An audit of the NestJS backend was done in early 2026, before the first
TypeORM migration existed. That version had about 4,700 lines of code, no
migrations, two unit specs and two e2e specs. The audit raised 45 findings:
5 critical, 14 high, 15 medium and 11 low.

This document is the follow-up, dated **2026-12-09**. Each finding was
re-checked against the current code in `apps/api/src`, and each one says how
it was handled and links to the code. Statuses:

- **Resolved**: the risk is closed in code.
- **Partially resolved**: some of it is fixed and the rest is described.
- **Open**: not fixed yet.

The `LANDLORD`/owner role that some findings mention has been removed
([migration](src/migrations/1782940436027-RemoveLandlordRole.ts)). The roles are
now `SUPER_ADMIN`, `MAINTAINER` and `TENANT`.

**Totals: 25 resolved, 7 partially resolved, 13 open.** All 5 critical findings
are resolved. The one open high finding is refresh-token revocation (H5).

## Summary

| ID | Finding | Severity | Status |
|---|---|---|---|
| C1 | JWT secret has a hardcoded fallback | 🔴 Critical | Resolved |
| C2 | Tenancy leak on resource-by-id reads | 🔴 Critical | Resolved |
| C3 | File uploads have no size limit | 🔴 Critical | Resolved |
| C4 | `synchronize: true`, no migrations | 🔴 Critical | Resolved |
| C5 | CORS wide open | 🔴 Critical | Resolved |
| H1 | Invitation tokens stored in plaintext | 🟠 High | Resolved |
| H2 | Deactivated users keep working tokens | 🟠 High | Resolved |
| H3 | No login rate limiting or brute-force protection | 🟠 High | Resolved |
| H4 | No Helmet; files served inline | 🟠 High | Resolved |
| H5 | Refresh tokens are never invalidated | 🟠 High | **Open** |
| H6 | Seed endpoint race condition | 🟠 High | Resolved |
| H7 | No transactions on multi-step writes | 🟠 High | Resolved |
| H8 | No "one pending schedule proposal" invariant | 🟠 High | Resolved |
| H9 | `device_tokens.token` not unique | 🟠 High | Resolved |
| H10 | No `onDelete` rules on foreign keys | 🟠 High | Resolved |
| H11 | N+1 queries and join fan-out in building lists | 🟠 High | Partially resolved |
| H12 | No pagination on list endpoints | 🟠 High | Partially resolved |
| H13 | Missing indexes on hot `WHERE` clauses | 🟠 High | Resolved |
| H14 | `any` in event payloads and DTOs | 🟠 High | Partially resolved |
| M1 | `markAsRead` throws a bare `Error` | 🟡 Medium | Resolved |
| M2 | Role dispatch in `BuildingsController` | 🟡 Medium | **Open** |
| M3 | `simple-array` columns for file references | 🟡 Medium | Resolved |
| M4 | No soft-delete on audit-critical records | 🟡 Medium | Partially resolved |
| M5 | No "one active tenancy per unit" constraint | 🟡 Medium | Partially resolved |
| M6 | Dead e2e test | 🟡 Medium | Resolved |
| M7 | No tests for the schedule-proposal state machine | 🟡 Medium | Resolved |
| M8 | No global serializer, so `@Exclude` does nothing | 🟡 Medium | Resolved |
| M9 | Invitation expiry depends on time zone | 🟡 Medium | Partially resolved |
| M10 | `null as any` instead of `IsNull()` | 🟡 Medium | Resolved |
| M11 | `RequestsService` is too large | 🟡 Medium | **Open** |
| M12 | File names in `Content-Disposition` not sanitized | 🟡 Medium | **Open** |
| M13 | Event-listener errors disappear | 🟡 Medium | Resolved |
| M14 | Magic numbers scattered | 🟡 Medium | **Open** |
| M15 | `@Global()` on `S3Module` | 🟡 Medium | **Open** |
| L1–L11 | Low findings (see [table below](#low-findings-)) | 🟢 Low | 3 resolved, 1 partial, 7 open |

---

## Critical findings 🔴

### C1. JWT secret has a hardcoded fallback: Resolved
The `'change-me-in-production'` fallback is gone from `src`. The JWT module
config and the strategy both throw at startup if `JWT_SECRET` is unset
([jwt.config.ts](src/config/jwt.config.ts#L5-L8),
[jwt.strategy.ts](src/modules/auth/strategies/jwt.strategy.ts#L19-L22)). The
refresh secret has no fallback either, but it is checked only when a refresh
token is signed or verified
([auth.service.ts](src/modules/auth/auth.service.ts#L407-L413)), not at boot.
Without it the API starts, and `POST /admin/bootstrap` creates the admin and
then fails with a 500 when it tries to issue the refresh token.

### C2. Tenancy leak on resource-by-id reads: Resolved
Three guards are registered globally as `APP_GUARD`s, in this order:
`ThrottlerGuard`, `JwtAuthGuard`, `RolesGuard`
([app.module.ts](src/app.module.ts#L51-L57)). Every route therefore needs
authentication unless it is marked `@Public()`. Reads by id call shared
assertions in [tenancy.ts](src/common/tenancy/tenancy.ts). An out-of-scope
request, building or expense returns 404 instead of 403
([requests.service.ts](src/modules/requests/requests.service.ts#L220-L231),
[buildings.service.ts](src/modules/buildings/buildings.service.ts#L55-L67),
[expenses.service.ts](src/modules/expenses/expenses.service.ts#L104-L116)).

Photo and sign-off download routes check scope before they stream anything
([requests.controller.ts](src/modules/requests/requests.controller.ts#L243-L285)).

Tests:
- [tenancy-isolation.e2e-spec.ts](test/tenancy-isolation.e2e-spec.ts) covers buildings over HTTP.
- [acceptance.e2e-spec.ts](test/acceptance.e2e-spec.ts#L46-L90) covers requests, expenses and announcements.
- A static scan in [acceptance.e2e-spec.ts](test/acceptance.e2e-spec.ts#L92-L180) fails if a handler has neither `@Roles` nor a public allow-list entry.
- [tenancy.spec.ts](src/common/tenancy/tenancy.spec.ts) unit-tests the assertions.

*Remaining gap:* schedule, comment and sign-off routes check scope inline and
return 403 instead of 404
([requests.service.ts](src/modules/requests/requests.service.ts#L652-L659)).
A caller who already has a request's UUID can learn that the request exists,
but cannot read its data.

### C3. File uploads have no size limit: Resolved
Every upload interceptor uses the shared
[`multerOptions`](src/common/upload/multer-options.ts#L14-L29). It sets
`limits.fileSize` to 10 MB and checks each file's MIME type against a
per-route allow-list. It is used in
[requests.controller.ts](src/modules/requests/requests.controller.ts#L59) and
[expenses.controller.ts](src/modules/expenses/expenses.controller.ts#L69).
Tested in [multer-options.spec.ts](src/common/upload/multer-options.spec.ts).

*Not done:* the check reads the client-declared MIME type only, without
looking at magic bytes. Storage is still `memoryStorage`, now with a bounded
size.

### C4. `synchronize: true`, no migrations: Resolved
`synchronize` is now `false` unconditionally, and migrations are opt-in through
`DB_MIGRATIONS_RUN`
([database.config.ts](src/config/database.config.ts#L14-L16)). The migration
history starts with a [baseline](src/migrations/1776474682510-Baseline.ts) in
[src/migrations](src/migrations). The CLI is configured in
[data-source.ts](src/data-source.ts).

### C5. CORS wide open: Resolved
`enableCors` now takes an explicit allow-list from `CORS_ORIGINS`, and the app
refuses to start if that variable is empty
([main.ts](src/main.ts#L32-L42)).

---

## High findings 🟠

### H1. Invitation tokens stored in plaintext: Resolved
Only the SHA-256 of the token is stored. Lookups hash the incoming token, and
the column is `@Exclude`d from serialization
([invitations.service.ts](src/modules/invitations/invitations.service.ts#L37-L38),
[invitation.entity.ts](src/modules/invitations/entities/invitation.entity.ts#L18-L21)).
Password-reset tokens use the same scheme
([auth.service.ts](src/modules/auth/auth.service.ts#L44-L45)). Tested in
[invitations-flow.e2e-spec.ts](test/invitations-flow.e2e-spec.ts#L331): the
stored value is the hash, and the hash never leaks through the list endpoint.

### H2. Deactivated users keep working tokens: Resolved
The JWT strategy rejects users who are missing or have `isActive` false
([jwt.strategy.ts](src/modules/auth/strategies/jwt.strategy.ts#L30-L36)).
No test covers this directly.

### H3. No login rate limiting or brute-force protection: Resolved
`@nestjs/throttler` is a global guard allowing 100 requests per minute. Routes
that sign in, create accounts or look up secrets opt into a stricter 10 per
minute with `@AuthThrottle()`: the auth controller, the public invitation-token
routes and `POST /admin/bootstrap`
([auth-throttle.ts](src/common/throttle/auth-throttle.ts),
[app.module.ts](src/app.module.ts#L35-L46)). The strict throttler skips every
other route; an earlier version registered it unconditionally, which capped the
whole API at 10 per minute. Tested in
[throttling.e2e-spec.ts](test/throttling.e2e-spec.ts). Login locks the
account for 15 minutes after 5 failures and returns 423
([auth.service.ts](src/modules/auth/auth.service.ts#L111-L164)). Tested in
[auth-flow.e2e-spec.ts](test/auth-flow.e2e-spec.ts#L44-L105).

### H4. No Helmet; files served inline: Resolved
`helmet()` is registered globally ([main.ts](src/main.ts#L19)). File downloads
send `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`
([requests.controller.ts](src/modules/requests/requests.controller.ts#L279-L283)).
Expense receipts are served by redirecting to a presigned S3 URL.

### H5. Refresh tokens are never invalidated: **Open**
Refresh tokens are still stateless JWTs. They are not rotated or revoked, and
there is no token table
([auth.service.ts](src/modules/auth/auth.service.ts#L367-L405)).
`POST /auth/logout` does nothing on the server, even though its API description
says it revokes the session
([auth.service.ts](src/modules/auth/auth.service.ts#L107-L109)).

Exposure is smaller than at audit time. Login now returns only an access token,
so only `/admin/bootstrap` and `/auth/refresh` itself issue refresh tokens. The
endpoint is still live, though, and a stolen refresh token can be renewed
indefinitely.

### H6. Seed endpoint race condition: Resolved
Bootstrap (`POST /admin/bootstrap`) runs its check and insert inside a
`SERIALIZABLE` transaction, so Postgres aborts one of two concurrent attempts
([auth.service.ts](src/modules/auth/auth.service.ts#L60-L90),
[admin.controller.ts](src/modules/admin/admin.controller.ts#L46-L57)). The route
is still public and returns 403 once an admin exists. The
[admin-flow.e2e-spec.ts](test/admin-flow.e2e-spec.ts#L31-L49) test covers that
sequential case. The concurrent case is not tested, and there is no
database-level unique index.

### H7. No transactions on multi-step writes: Resolved
These flows now run in `dataSource.transaction`:
- Request create, resolve, sign-off and the schedule actions ([requests.service.ts](src/modules/requests/requests.service.ts#L104)).
- Invitation accept, the old `register` flow ([invitations.service.ts](src/modules/invitations/invitations.service.ts#L238)).
- Password reset.

S3 uploads happen before the transaction and attachment rows are written
inside it. Tenant assignment is the one remaining multi-step write without a
transaction; see M5.

### H8. No "one pending schedule proposal" invariant: Resolved
A partial unique index on `(request_id) WHERE status = 'PENDING'` enforces it
([schedule-proposal.entity.ts](src/modules/requests/entities/schedule-proposal.entity.ts#L15),
[baseline migration](src/migrations/1776474682510-Baseline.ts#L31)). Counter-proposals
also lock the active row with `pessimistic_write`
([requests.service.ts](src/modules/requests/requests.service.ts#L479-L486)).
Tested in [schedule-flow.e2e-spec.ts](test/schedule-flow.e2e-spec.ts#L130).

### H9. `device_tokens.token` not unique: Resolved
The column is now unique
([device-token.entity.ts](src/modules/notifications/entities/device-token.entity.ts#L24-L25)).
Registration upserts by token and moves an existing token to the new user
([push-notification.service.ts](src/modules/notifications/push-notification.service.ts#L72-L93)).
Tested in [notifications-devices.e2e-spec.ts](test/notifications-devices.e2e-spec.ts#L134-L171).

### H10. No `onDelete` rules on foreign keys: Resolved
Every foreign key in the baseline schema has an explicit `CASCADE`, `RESTRICT`
or `SET NULL` rule
([baseline migration](src/migrations/1776474682510-Baseline.ts#L61-L92)).

### H11. N+1 queries and join fan-out in building lists: Partially resolved
The owner dashboard that made one query per building was deleted along with the
landlord role. Building lists still eager-load `units.unitTenants.tenant`
([buildings.service.ts](src/modules/buildings/buildings.service.ts#L42-L53)).
The maintainer request list loads that same tree just to collect unit ids
([requests.service.ts](src/modules/requests/requests.service.ts#L202-L204)).

### H12. No pagination on list endpoints: Partially resolved
A shared [`PaginationQueryDto`](src/common/pagination/pagination-query.dto.ts)
caps `limit` at 100. These lists use it or the same cap:
- requests
- announcements
- expenses
- invitations
- admin users
- admin buildings

Still open:
- `GET /buildings` is unpaginated ([buildings.controller.ts](src/modules/buildings/buildings.controller.ts#L31-L44)).
- `GET /notifications` paginates but reads `limit` as a raw query value with no cap ([notifications.controller.ts](src/modules/notifications/notifications.controller.ts#L23-L32)).

### H13. Missing indexes on hot `WHERE` clauses: Resolved
The baseline migration indexes every hot path the audit named:
- `notifications (user_id, created_at)`
- `maintenance_requests.tenant_id` and `maintenance_requests.unit_id`
- `unit_tenants`
- foreign keys on buildings, expenses and announcements

([baseline migration](src/migrations/1776474682510-Baseline.ts#L12-L60)).
Indexes on `users.role` and `users.isActive` are still missing; see L8.

### H14. `any` in event payloads and DTOs: Partially resolved
The risk the audit described did happen: the `schedule.counterProposed`
listener read `counterProposedBy` from a payload that carried `proposedBy`,
threw, and `safeEmit` logged and dropped every counter-proposal notification.
Both schedule-proposal events now share one payload type,
[`ScheduleProposedEvent`](src/modules/requests/schedule-events.ts), used by the
emitter and both listeners, so a renamed field is a compile error. Tested in
[schedule-flow.e2e-spec.ts](test/schedule-flow.e2e-spec.ts).

Still open: the other listeners (`request.*`, `schedule.accepted`,
`signoff.*`) declare their payloads with `any`
([notifications.service.ts](src/modules/notifications/notifications.service.ts#L123-L270)),
and several `as any` casts remain in the admin and auth code.

---

## Medium findings 🟡

### M1. `markAsRead` throws a bare `Error`: Resolved
It now throws `NotFoundException`, scoped by `userId`
([notifications.service.ts](src/modules/notifications/notifications.service.ts#L96-L103)).

### M2. Role dispatch in `BuildingsController`: **Open**
`findAll` still branches on `user.role` in the controller
([buildings.controller.ts](src/modules/buildings/buildings.controller.ts#L36-L43)).

### M3. `simple-array` columns for file references: Resolved
Files now live in an `attachments` table with filename, content type, size and
S3 key per file
([attachment.entity.ts](src/common/attachments/entities/attachment.entity.ts),
[attachments.service.ts](src/common/attachments/attachments.service.ts)).

### M4. No soft-delete on audit-critical records: Partially resolved
The API has no endpoint that deletes expenses, requests or sign-offs, so a user
cannot hard-delete them. The schema still has no `@DeleteDateColumn`, and
cascades such as building → expenses would remove them if a parent row were
deleted directly
([baseline migration](src/migrations/1776474682510-Baseline.ts#L61-L92)).

### M5. No "one active tenancy per unit" constraint: Partially resolved
A partial unique index allows only one primary tenancy per unit
([unit-tenant.entity.ts](src/modules/buildings/entities/unit-tenant.entity.ts#L15-L16)).
`assignTenant` still clears the old primary and inserts the new row as separate
statements with no transaction
([buildings.service.ts](src/modules/buildings/buildings.service.ts#L139-L151)).

### M6. Dead e2e test: Resolved
`app.e2e-spec.ts` was deleted. A [health endpoint](src/health/health.controller.ts)
and [health.e2e-spec.ts](test/health.e2e-spec.ts) replace it.

### M7. No tests for the schedule-proposal state machine: Resolved
[schedule-flow.e2e-spec.ts](test/schedule-flow.e2e-spec.ts) runs propose,
counter-propose, accept and the rejection paths against a real database.
[request-transitions.e2e-spec.ts](test/request-transitions.e2e-spec.ts) covers
decline and supersede.

### M8. No global serializer, so `@Exclude` does nothing: Resolved
The global `TransformInterceptor` runs `instanceToPlain` on every response
([transform.interceptor.ts](src/common/interceptors/transform.interceptor.ts#L32)),
so `@Exclude()` on `User.password` now takes effect
([user.entity.ts](src/modules/users/entities/user.entity.ts#L22)). This uses a
different mechanism from the `ClassSerializerInterceptor` the audit suggested,
with the same result.

### M9. Invitation expiry depends on time zone: Partially resolved
The scheduling columns were moved to `timestamptz`
([migration](src/migrations/1792066886036-ScheduleColumnsToTimestamptz.ts)).
`invitations.expires_at` is still `timestamp` without a time zone
([invitation.entity.ts](src/modules/invitations/entities/invitation.entity.ts#L42)).
It is safe while the API's `TZ` stays the same, and it shifts if `TZ` changes.

### M10. `null as any` instead of `IsNull()`: Resolved
The lookup now uses `IsNull()`
([invitations.service.ts](src/modules/invitations/invitations.service.ts#L166)).

### M11. `RequestsService` is too large: **Open**
The service has grown from 484 to about 800 lines. Attachment storage moved to
`AttachmentsService` and visit reminders to `VisitRemindersService`, but
scheduling, comments and sign-off are still in this one service
([requests.service.ts](src/modules/requests/requests.service.ts)).

### M12. File names in `Content-Disposition` not sanitized: **Open**
This is now more exposed than at audit time. Attachments store the client's
`originalname` ([requests.service.ts](src/modules/requests/requests.service.ts#L97)),
and download routes put it unescaped into `filename="..."`
([requests.controller.ts](src/modules/requests/requests.controller.ts#L281)).
Node rejects CR/LF in header values, which blocks header injection, but a quote
in the name can still break the header parameter.

### M13. Event-listener errors disappear: Resolved
Every emit goes through [`safeEmit`](src/common/events/safe-emit.ts). It uses
`emitAsync` and logs any listener that rejects. Work that must not be lost, such
as scheduled announcements and visit reminders, runs on pg-boss jobs with
retries instead ([jobs.service.ts](src/common/jobs/jobs.service.ts)).

### M14. Magic numbers scattered: **Open**
Some values are now named constants in their own files: the invitation TTL
([invitations.service.ts](src/modules/invitations/invitations.service.ts#L35))
and the lockout thresholds
([auth.service.ts](src/modules/auth/auth.service.ts#L40-L42)). None of them come
from config. The bcrypt cost `10` is repeated in six places.

### M15. `@Global()` on `S3Module`: **Open**
This was kept on purpose and extended: `S3Module`, `AttachmentsModule` and
`JobsModule` are all `@Global()`
([s3.module.ts](src/common/services/s3.module.ts#L6)).

---

## Low findings 🟢

| # | Finding | Status | Notes |
|---|---|---|---|
| L1 | Inconsistent method naming | Open | `findAll`/`list`/`findById` are still mixed. |
| L2 | `console.warn` in Firebase config | Open | Still uses `console` ([firebase.config.ts](src/config/firebase.config.ts#L8)). |
| L3 | `as any` on JWT expiry | Open | [jwt.config.ts](src/config/jwt.config.ts#L12), [auth.service.ts](src/modules/auth/auth.service.ts#L401). |
| L4 | No `maxCount` on the sign-off upload | Resolved | `FilesInterceptor('signedPdf', 1, ...)` ([requests.controller.ts](src/modules/requests/requests.controller.ts#L124)). |
| L5 | Missing `UpdateDateColumn` on some entities | Open | Still missing on comments, recipients, device tokens and notifications. |
| L6 | `forwardRef` between Buildings and Users | Open | Still there ([buildings.module.ts](src/modules/buildings/buildings.module.ts#L11)). |
| L7 | No OpenAPI schemas | Partially resolved | The Swagger CLI plugin derives request DTO schemas. Most operations still have no response schema. |
| L8 | No index on `users.role` / `users.isActive` | Open | Not in any migration. |
| L9 | `AdminUpdateUserDto` can promote to `SUPER_ADMIN` | Open | Still accepts any `Role` ([update-user.dto.ts](src/modules/admin/dto/update-user.dto.ts#L14-L15)). |
| L10 | No per-test database for e2e | Resolved | Separate `_test` database, `resetDatabase` between tests, one worker ([setup-env.ts](test/setup-env.ts#L17), [db-test-app.ts](test/db-test-app.ts#L48)). |
| L11 | No `.prettierrc` | Resolved | [.prettierrc](.prettierrc) is committed and enforced through `eslint-plugin-prettier`. |
