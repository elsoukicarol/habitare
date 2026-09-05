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
    npm run contract     # regenerate OpenAPI + client types
    npm run typecheck    # both apps
    npm test             # both apps

Per-app work is normal npm inside `apps/api` or `apps/mobile`.

`npm run dev` is `scripts/dev.sh`: the API runs in the background with its output
prefixed `[api]`, Expo runs in the foreground so it keeps the TTY, its QR code and
its keypress menu (`a`, `i`, `r`, `j`). `set -m` puts the API in its own process
group, so the script's trap can tear down the whole tree. Deliberately no runner
dependency - a root `concurrently` would mean a root `node_modules`.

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

**The generated contract is currently shallow.** `npm run contract` runs, but
every DTO schema in `openapi.generated.json` comes out with no properties, so
`types.generated.ts` has all 54 paths and no request or response bodies.
`nest-cli.json` configures the `@nestjs/swagger` plugin to derive schemas from
TypeScript types and class-validator decorators, and no DTO declares
`@ApiProperty` by hand - but `openapi:dump` runs under `ts-node`, which does not
apply Nest CLI compiler plugins. Dumping from `nest build` output instead would
populate the schemas. Until then the generated types cannot catch DTO drift.


**Enum drift is the standing hazard.** The client re-declares server enums as
string-literal unions in `features/*/types.ts` instead of importing generated
types. These are known to disagree today — `apps/mobile` sends `APPLIANCES` for a
request category while `apps/api` accepts only `APPLIANCE`, and the client omits
`HVAC` entirely. When touching an enum, change both sides, or better, switch the
call site to the generated types.

**NativeWind drops `style` as a function.** css-interop spreads the `style` prop
into a plain object, so `style={({ pressed }) => ...}` silently becomes `{}` at
runtime. Put styles on an inner `View` and use `Pressable`'s children-as-function
for pressed state. An ESLint rule in `apps/mobile/eslint.config.mjs` blocks the
pattern.

**Firebase config files are not in the repo.** `GoogleService-Info.plist` and
`google-services.json` are gitignored. Device builds need them supplied out of
band; without them a prebuild fails.

**Expo Go has no Firebase native module.** `features/devices/api.ts` requires
`@react-native-firebase/messaging` lazily and only outside Expo Go. Keep it a
conditional `require` — a static import crashes on load in Expo Go. RNFB 26 is
modular-only; there is no default export and no `messaging()` callable.

**`apps/api` has a pre-existing typecheck failure** in
`test/supporting-reads.e2e-spec.ts` under the full `tsconfig.json`. Builds are
unaffected because `tsconfig.build.json` excludes tests.

**API e2e tests need a live PostgreSQL.** Unit tests run without one.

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
