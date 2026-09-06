---
name: vertical-slice
description: Add or change an API endpoint end to end across apps/api and apps/mobile — DTO, controller, service, entity, migration, contract regeneration, client api.ts, types, screen and i18n key. Use when adding a feature, adding or changing a route or DTO field, or when an endpoint exists on one side of the repo but not the other.
---

# Vertical slice

The two apps have near-identical feature folders, so a half-finished slice looks
finished. Work the list top to bottom; the ordering matters because the contract
regeneration in the middle is what types the client half.

Feature folders that must stay paired:

    announcements  auth  buildings  expenses  invitations  notifications  requests

`apps/mobile` additionally has `devices` and `profile`; `apps/api` additionally
has `admin` and `users`. Those five have no counterpart by design.

## API side

1. **Entity** — `apps/api/src/modules/<feature>/entities/`. Column changes mean a
   migration; use the `migration` skill and do not hand-write SQL into an
   existing migration file.
2. **DTO** — `dto/`. Decorate with class-validator; the Swagger plugin derives
   the whole schema from those decorators plus the TypeScript type. **Do not add
   `@ApiProperty` by hand** — no DTO in this repo does, and mixing the two styles
   makes the derived schema unpredictable.
3. **Service** — business logic and tenancy scoping. A tenant sees only their
   unit, a maintainer only their assigned buildings. Getting this wrong is a data
   leak that no test currently catches for new endpoints, so add one.
4. **Controller** — route plus role guard. Responses are enveloped.
5. **Enums** — new values go in `apps/api/src/common/enums/` and get exported
   from its `index.ts`.

## The contract

```bash
npm run contract
```

Regenerates `apps/api/openapi.generated.json` and then
`apps/mobile/src/api/types.generated.ts`. Never edit either by hand.

Requires `apps/api/.env` — without it config validation fails **silently** and
`openapi:dump` exits 1 with no output, which reads as a hang.

Confirm the new route landed before moving on; a controller that failed to
register produces no error, just an absent path:

```bash
node -e "console.log(Object.keys(require('./apps/api/openapi.generated.json').paths).filter(p=>/<fragment>/.test(p)))"
```

**Request bodies are typed; responses mostly are not.** The plugin derives DTO
properties, not return types, so 55 of 63 operations still have no response
schema. Type what you send from the generated types; the shape you receive is
still hand-written on the client.

## Mobile side

6. **`features/<feature>/api.ts`** — TanStack Query hook. Use `api.get/post` from
   `@/api/client`; the envelope unwrap and the bearer token are already handled
   by interceptors. Invalidate the right query keys in `onSuccess`.
7. **`features/<feature>/types.ts`** — response shapes. For any enum, prefer the
   generated types over a fresh `as const`; if you must re-declare, add a row to
   `PAIRS` in `.claude/skills/enum-parity/check.mjs` in the same commit.
8. **Screen / component** — `screens/` and `components/`. Styling is NativeWind.
   `style={({ pressed }) => ...}` silently becomes `{}` — put styles on an inner
   `View` and use `Pressable`'s children-as-function. An ESLint rule blocks it.
9. **i18n** — every user-facing string gets a key in
   `apps/mobile/src/locales/en.json`. A missing key renders the raw key to the
   user and passes both typecheck and tests.
10. **Per-value maps** — a new enum value usually needs an entry in `icons.ts`,
    `statusColors.ts` and `statusTone.ts` too. `features/requests/__tests__/categories.test.ts`
    is the model guard test for this.

## Finish

```bash
bash .claude/skills/preflight/run.sh
```

Then the `open-pr` skill, which needs the QA steps you can only write while the
change is fresh.
