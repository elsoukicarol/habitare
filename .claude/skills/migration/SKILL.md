---
name: migration
description: Create, generate, review, run or revert a TypeORM migration in apps/api. Use when a change touches an entity column, index, relation or a Postgres enum type, or when the API fails to start with a schema mismatch.
---

# Migrations

Migrations live in `apps/api/src/migrations/` and run against the data source at
`apps/api/src/data-source.ts`. All commands are run from `apps/api`.

Requires `.env` — TypeORM reads the same validated config as the app, and a
missing file fails silently rather than reporting a bad connection string.

## Generate from an entity change

Edit the entity first, then let TypeORM diff it against the live database:

```bash
cd apps/api
npm run migration:generate -- src/migrations/DescribeTheChange
```

Generating requires a **running Postgres already migrated to head** — the diff is
against the real schema, not against the other migration files. An un-migrated
database produces a migration that recreates half the schema.

Use `npm run migration:create -- src/migrations/Name` instead for data
backfills and anything TypeORM cannot infer.

## Review before running

Always read the generated file. Two things to check every time:

- **Destructive statements.** A renamed property generates `DROP COLUMN` +
  `ADD COLUMN`, silently discarding the data. Rewrite it as a rename.
- **`down()` actually reverses `up()`.** Generated `down()` methods are often
  incomplete for enum and index changes.

## Postgres enums

Adding a value to a TypeScript enum in `common/enums/` does **not** change the
Postgres enum type. The column will reject the new value at runtime while every
typecheck passes. The generated migration for this is verbose — Postgres cannot
drop a value from an enum type, so TypeORM rewrites the type through a temporary
one. Read it closely and keep the old type dropped at the end.

Change all three together, or the value is unreachable:

1. `apps/api/src/common/enums/<name>.enum.ts`
2. the migration altering the Postgres type
3. the client mirror — run `node .claude/skills/enum-parity/check.mjs`

## Run and revert

```bash
npm run migration:run
npm run migration:revert     # one migration, the most recent
```

Verify `down()` before merging by running the pair: `run`, `revert`, `run`.

## Conventions

- Timestamps order the run; never renumber an existing file.
- `1776474682510-Baseline.ts` is the squashed starting point — leave it alone.
- One concern per migration. A schema change plus a data backfill in one file
  cannot be partially reverted.
- Migrations are append-only once merged. Edit a landed migration and every
  developer's database silently diverges from yours — write a new one.

## After

`npm run contract` if entity changes reached a DTO, then
`bash .claude/skills/preflight/run.sh`. API e2e tests need a live Postgres and
are the only ones that exercise migrations:

```bash
npm --prefix apps/api run test:e2e
```
