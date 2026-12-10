# Habitare

Property maintenance platform. Two apps, one repo.

| | path | stack |
|---|---|---|
| Mobile client | `apps/mobile` | Expo SDK 57, React Native 0.86, React 19, TypeScript 6 |
| API | `apps/api` | NestJS 11, TypeORM, PostgreSQL |

Roles are `SUPER_ADMIN`, `MAINTAINER`, `TENANT`. Buildings contain units; tenants
occupy units; maintainers are assigned to buildings.

## Why one repo

The two sides share a contract and nothing else. `apps/api` generates
`openapi.generated.json`; `apps/mobile` consumes it to produce
`src/api/types.generated.ts`. Before they were co-located, that script pointed at
`../server/`, a directory that never existed, so client types were written by hand
and drifted from the server silently.

Regenerate the contract after any DTO or controller change:

    npm run contract     # dumps OpenAPI from the API, then regenerates client types

`types.generated.ts` is gitignored, so a fresh checkout must run this before the
generated types exist.

## No npm workspaces — deliberate

Each app installs its own `node_modules` and keeps its own lockfile. Metro's
resolver and hoisted dependencies conflict, and the two apps share no runtime
dependency, so hoisting buys nothing and costs a class of resolution bugs that
only appear in device builds.

Install both: `npm run setup`. Never add a root `dependencies` block.

## Commands

    npm run setup        # install both apps
    npm run dev          # API + Expo together (Ctrl-C stops both)
    npm run api          # NestJS watch mode
    npm run mobile       # Expo dev server
    npm run storage      # local S3 (S3Mock in Docker) for file uploads
    npm run contract     # regenerate OpenAPI + client types
    npm run typecheck    # both apps
    npm test             # both apps

Per-app work is normal npm inside `apps/api` or `apps/mobile`.

`npm run dev` is `scripts/dev.sh`: the API runs in the background with its output
prefixed `[api]`, Expo runs in the foreground so it keeps the TTY, its QR code and
its keypress menu (`a`, `i`, `r`, `j`). `set -m` puts the API in its own process
group, so the script's trap can tear down the whole tree. Deliberately no runner
dependency - a root `concurrently` would mean a root `node_modules`.

## Skills

Repeatable workflows live in `.claude/skills/` and are committed, so they apply
to everyone working the repo.

| skill | use it for |
|---|---|
| `enum-parity` | check client enum mirrors against the generated contract |
| `vertical-slice` | add or change an endpoint across both apps |
| `migration` | create, review, run or revert a TypeORM migration |
| `preflight` | every PR gate, with this repo's known failures separated out |
| `self-review` | senior-engineer review of your branch before it becomes a PR |
| `apply-review` | implement the findings that review produced |
| `open-pr` | PR body written from the diff, plus replicable QA steps |

The review pass runs as the `senior-reviewer` agent in `.claude/agents/`, which
weights this repo's own failure modes - tenancy scoping, half-finished vertical
slices, unmapped enum unions. Findings land in `.claude/review/findings.md`
(gitignored) and `apply-review` consumes them.

## Module symmetry

Feature folders line up almost one-to-one, and a change on one side usually needs
its counterpart:

    announcements  auth  buildings  expenses  invitations  notifications  requests

`apps/mobile` additionally has `devices` (push registration) and `profile`.
`apps/api` additionally has `admin` and `users`.

## Gotchas

**`.env` is required and not in git.** Both apps need one; `.env.example` shows
the shape. The API fails config validation *silently* without it - `openapi:dump`
exits 1 with no output at all, which looks like a hang or a broken script.

**The contract types requests, not responses.** KAN-83 moved `openapi:dump` to
`nest build && node dist/scripts/dump-openapi.js`, so the `@nestjs/swagger`
plugin configured in `nest-cli.json` now runs and all 36 DTO schemas carry
properties derived from their class-validator decorators. Keep declaring DTOs
with decorators alone - no DTO uses `@ApiProperty` by hand, and mixing the two
styles makes the derived schema unpredictable.

The plugin derives DTO *properties*, not return types: 55 of 63 operations still
have no response schema. So the generated types can type what the client
**sends** but not what it **receives**, and response shapes in
`features/*/types.ts` are still hand-written.

**Enum drift is the standing hazard.** The client re-declares server enums as
string-literal unions in `features/*/types.ts` instead of importing generated
types. A mismatch is a runtime 400, never a compile error, so neither typecheck
nor the test suite catches one. When touching an enum, change both sides - or
better, switch the call site to the generated types - then run:

    node .claude/skills/enum-parity/check.mjs

**Case is directional.** Requests are validated uppercase by `@IsEnum`, but
responses are lowercased on the way out - `toInvitationView`, `toUserPublic` and
the `@Transform(..., { toPlainOnly: true })` on `User.role`, which covers
`user.role`, `invitation.role` and `notification.type`. Request status, category
and priority are uppercase both ways. A client union spanning both directions
looks correct against whichever half you test; declare two types instead, as
`features/invitations/types.ts` does.

One disagreement is outstanding as of 2026-09-06: `features/expenses/types.ts`
re-exports the six request categories as `EXPENSE_CATEGORIES`, leaving the
server's `CLEANING`, `LANDSCAPING` and `GENERAL` unreachable. It is baselined in
`.claude/skills/enum-parity/known-drift.json`, so the check reports it without
failing. Request categories were aligned by KAN-82.

**NativeWind drops `style` as a function.** css-interop spreads the `style` prop
into a plain object, so `style={({ pressed }) => ...}` silently becomes `{}` at
runtime. Put styles on an inner `View` and use `Pressable`'s children-as-function
for pressed state. An ESLint rule in `apps/mobile/eslint.config.mjs` blocks the
pattern.

**Uploads need S3, real or local.** Photos, evidence, signed PDFs and receipts
all go through `S3Service`. Empty `AWS_*` keys fail every upload with a 500
(`AuthorizationHeaderMalformed`). For local dev run `npm run storage` and set
`AWS_S3_ENDPOINT` / `AWS_S3_PUBLIC_ENDPOINT` as `apps/api/.env.example`
describes. The public endpoint must be the machine's LAN address, not
`localhost`, because the phone opens signed photo URLs directly. Update it when
your network changes. MinIO is not used: it no longer publishes public images.

**Firebase config files are not in the repo.** `GoogleService-Info.plist` and
`google-services.json` are gitignored. Device builds need them supplied out of
band; without them a prebuild fails.

**Expo Go has no Firebase native module.** `features/devices/api.ts` requires
`@react-native-firebase/messaging` lazily and only outside Expo Go. Keep it a
conditional `require` — a static import crashes on load in Expo Go. RNFB 26 is
modular-only; there is no default export and no `messaging()` callable.

**Delayed work runs on pg-boss, in the app's own Postgres.** `common/jobs/`
wraps it; nothing else imports `pg-boss`. Queues today: `announcement-publish`
(scheduled announcements) and `visit-reminder` (24 hours and 5 minutes before a
confirmed visit). Rules that keep it correct:
- Enqueue with `JobsService.enqueue(manager, ...)` inside the transaction that
  causes the job, never after commit - it throws outside a transaction.
- Handlers must be safe to run twice: a throw retries with backoff. Call
  services directly from a handler, not via `@OnEvent` - event listeners
  swallow errors, so the job would never see a failure.
- Prefer checking at run time over cancelling: a visit reminder carries the
  visit time it was made for and drops itself if the request moved on.
- Deduplicate with `dedupeKey`, which becomes the job id. pg-boss's own
  `singletonKey` does nothing on a standard queue.
- pg-boss creates and migrates its own `pgboss` schema on startup, outside
  TypeORM migrations.
- pg-boss is ESM-only. Node loads it, Jest cannot, so both Jest configs map it
  to `apps/api/test/pg-boss.stub.ts`. Tests call job handlers directly.

**Scheduling columns are `timestamptz`; most other timestamps are not.**
`scheduled_date`, `proposed_date` and `published_at` name instants. Older
`timestamp` columns hold the API process's local wall time, so changing the
API's `TZ` shifts them.

**API e2e tests need a live PostgreSQL.** Unit tests run without one.

**CI** (`.github/workflows/ci.yml`) runs on every PR and push to `main`: API
typecheck under the full `tsconfig.json` (tests included), unit tests,
migrations against an empty database, e2e tests against Postgres 16, and a
check that the committed `openapi.generated.json` matches what the code
generates; mobile typecheck, lint and tests; and enum parity. It does not lint
the API, which still carries ~586 pre-existing prettier errors.

**Controller-level e2e specs must register fake guards as `APP_GUARD`.**
Production guards are global, so `overrideGuard()` on a module without
`AppModule` overrides nothing and no guard runs - the route looks open and
`@CurrentUser()` is undefined. See `test/tenancy-isolation.e2e-spec.ts`.

## Conventions

- API responses are enveloped; `apps/mobile/src/api/envelope.ts` unwraps them.
  A 401 anywhere clears the session globally via the axios interceptor.
- Auth is JWT bearer, attached by an axios request interceptor from the Zustand
  auth store.
- Server-side secrets and tokens are stored hashed. Raw invitation tokens are
  returned exactly once, at create/resend.
- Mobile styling is NativeWind/Tailwind; shared primitives live in
  `apps/mobile/src/components/ui`.
- User-facing strings go through `i18n-js`; add keys to `src/locales`.
