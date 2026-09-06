---
name: enum-parity
description: Check that hand-declared client enums in apps/mobile/src/features/*/types.ts still match the server enums in the generated OpenAPI contract. Use when adding or changing any enum, DTO, or class-validator decorator on either app, when a request fails with a 400 on a valid-looking value, and before opening a PR that touches apps/api/src/common/enums/.
---

# Enum parity

The client re-declares server enums as string-literal unions instead of importing
the generated types. A mismatch is a **runtime 400, never a compile error** — the
one class of bug in this repo that both typecheck and the test suite pass over.

## Check

```bash
node .claude/skills/enum-parity/check.mjs
node .claude/skills/enum-parity/check.mjs --strict   # fail on known drift too
```

Exits 1 on **new** drift. Pairs listed in `known-drift.json` are printed but
tolerated, so a red run always means something you just broke. Reads `apps/api/openapi.generated.json` as the source of truth
— not the TypeScript enums — because the contract carries what the server
actually accepts on the wire, including view-layer transforms.

**Regenerate the contract first if the API changed in this session**, otherwise
the check grades against a stale spec:

```bash
npm run contract
```

## Reading the output

| Result | Meaning | Action |
|---|---|---|
| `client sends 'x'` | Client can emit a value the server rejects | **Fix.** This is a live 400. |
| `client cannot express 'x'` | Server state unreachable from the app | **Fix,** unless deliberate — then set `subsetOk` |
| `subset by design` | Client intentionally offers fewer options | None |
| `same values, different order` | Sets agree, order differs | None, unless the UI relies on order |
| `map is stale` | A mapped symbol or schema no longer exists | Update `PAIRS` in `check.mjs` |
| `now matches the contract` | A baselined pair got fixed | Delete it from `known-drift.json` |

Never silence a new error by adding it to `known-drift.json` — that file is for
drift that pre-dates the check, and the run fails if an entry is no longer
drifting, so it cannot rot quietly.

## Case is directional

The API is asymmetric, and this is the trap that produced the invitation bug:

| Direction | Case | Set by |
|---|---|---|
| Request in | **UPPERCASE** | `@IsEnum(Role)` on the DTO — the raw TS enum |
| Response out | **lowercase** | `toInvitationView`, `toUserPublic`, `@Transform(..., { toPlainOnly: true })` |

The transform applies to `user.role`, `invitation.role` and `notification.type`
— *not* to request status, category or priority, which are uppercase in both
directions. Check for a `toLowerCase()` on the serializing path before assuming.

A client union that covers both directions at once will look correct against
whichever half you test. Declare two types when the cases differ; the invitations
feature is the worked example.

## Fixing drift

Change the client to match the contract, not the reverse — the server enum and
its DB enum in the migration are in agreement, and moving the server means a
migration. Then:

1. Add the value to the client's `as const` array, **in the server's order**.
2. Give it a label in `apps/mobile/src/locales/en.json` — a missing key ships the
   raw enum name to the user.
3. Check for a per-value map that now has a hole: `icons.ts`, `statusColors.ts`,
   `statusTone.ts` in `features/requests/`, and any `CategoryBadge` gradient.
4. Re-run the check.

`features/requests/__tests__/categories.test.ts` is the model for a guard test —
it asserts every category has both an icon and a translated label.

## Adding a new enum

Add a row to `PAIRS` in `check.mjs` the moment a new client union mirrors a
server one. An unmapped union is invisible to this check, which is exactly how
the current drift survived.

If the server enum has no `enum` block in the contract, it is not reaching the
wire types — it is probably declared as a bare TypeScript union on an `interface`
rather than a class-validator DTO, so the Swagger plugin cannot see it. Map it
only once the contract carries it.

## Known drift

Two issues are outstanding, both baselined in `known-drift.json` so they report
without failing the run. Fixing one means deleting its entry in the same commit:

- **`InvitationRole` sends lowercase.** `NewInvitationScreen.tsx` validates
  `z.enum(['tenant', 'maintainer'])` and posts it unchanged, but
  `CreateInvitationDto` is `@IsEnum(Role)` — uppercase only. The *response* is
  lowercased by `toInvitationView`, which is what makes the client union look
  right. Creating an invitation from the app 400s. **Fixed by KAN-85**, which
  removes this entry.
- **`EXPENSE_CATEGORIES` is the request category list.** `features/expenses/types.ts`
  re-exports `CATEGORIES` (6 values); the server's expense enum has 9. `CLEANING`,
  `LANDSCAPING` and `GENERAL` are unreachable. Noted in PR #4 and filed separately.
