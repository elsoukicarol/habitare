---
name: preflight
description: Run every check that gates a Habitare PR — typecheck, lint, tests and enum parity across both apps — and separate real breakage from this repo's known pre-existing failures. Use before opening a PR, before declaring work finished, or when asked whether a change is safe to push.
---

# Preflight

```bash
bash .claude/skills/preflight/run.sh
```

Runs seven checks, prints a summary table, exits 1 if any fail. Read-only: it
never calls `npm --prefix apps/api run lint`, because that script carries `--fix`
and would rewrite files mid-check.

**API lint covers only the files your branch changed.** `apps/api` has ~586
pre-existing prettier errors — which is why its lint script auto-fixes — so a
repo-wide read-only run would be pure noise. The step reports `skip` when the
branch touches no API source, which is expected on a mobile-only change.

## Baseline as of 2026-09-06

Compare against this before blaming your change. A count that merely *differs*
is not a regression — tests get added.

| Check | Expected |
|---|---|
| api typecheck | clean |
| api lint | clean on changed files, or `skip` |
| api tests | 3 suites, 18 tests |
| mobile typecheck | clean |
| mobile lint | 0 errors, **5 warnings** |
| mobile tests | 15 suites, 106 tests |
| enum parity | ok, **2 known issues outstanding** |

## Known failures — not yours

- **Enum parity reports 2 known issues but still passes.** Invitation role case
  and expense categories, both baselined in
  `.claude/skills/enum-parity/known-drift.json` so that a *red* run always means
  new breakage. Do not silence a new error by adding it to that file.
- **5 mobile lint warnings**, all `react-hooks/incompatible-library` on React
  Hook Form's `watch()`. Warnings, not errors; the run still exits 0.
- **~586 API lint errors exist repo-wide**, nearly all prettier formatting. Not
  your problem unless they are in a file you touched.
- **`test/supporting-reads.e2e-spec.ts` fails under the full `tsconfig.json`**
  (`error TS2339` at line 173). This script does not hit it — `npm run typecheck`
  uses `tsconfig.build.json`, which excludes tests — so do not "fix" it by
  pointing the script at the full config.

## Not covered

- **API e2e tests need a live PostgreSQL** and are excluded. Run
  `npm --prefix apps/api run test:e2e` yourself when the change touches queries,
  tenancy scoping or migrations.
- **Nothing here runs the app on a device.** Typecheck cannot catch a NativeWind
  `style`-as-function bug or a missing i18n key at a screen. For anything
  user-facing, do the QA pass in the `open-pr` skill.

## If the contract changed

Run `npm run contract` *before* preflight when the API's DTOs or controllers
moved. `types.generated.ts` is gitignored, so a stale local copy fails mobile
typecheck for reasons unrelated to your diff — and enum parity would grade
against yesterday's spec.
