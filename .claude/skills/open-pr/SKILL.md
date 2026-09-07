---
name: open-pr
description: Open a Habitare pull request with a body written from the actual diff and QA steps a reviewer can replicate on a device. Use when asked to open, raise, submit or draft a PR, when finishing a ticket, or when asked to write a PR description or QA steps for work already on a branch.
---

# Open a PR

Habitare PR bodies explain a change to someone who has not read the diff, and
they are honest about what is *not* fixed. Match the house style — read
`gh pr view 5 --json body` for the reference example.

## Before writing

```bash
git diff main...HEAD --stat
git log main..HEAD --oneline
bash .claude/skills/preflight/run.sh
```

Run `/self-review` first if you have not already. **Outstanding blockers gate
the PR** — if the author chooses to open anyway, the body must name each one
under a `## Known issues` heading. A blocker that is silently dropped between
review and PR is worse than one that was never found.

Write the body from the diff you just read, never from the plan you had going in.
The two diverge, and the diff is what ships.

If the branch is still `main`, branch first: `KAN-<id>-<kebab-summary>`, matching
`KAN-83-openapi-dump-from-build`.

## Body structure

Title: `KAN-<id>: <imperative summary>`. Open with `Fixes KAN-<id>.` — or
`Addresses KAN-<id>.` when the ticket is only partly closed.

Then, in order, keeping only the sections that carry weight:

**`## The bug`** / **`## The problem`** — the user-visible symptom first, then the
mechanism. *"A tenant selecting 'Appliances' could not submit a request at all"*
lands; *"the enum was wrong"* does not.

**`## The change`** — what you did and why that way. Quote the decisive diff hunk
when a change is one or two lines.

**`## Result`** — a before/after table whenever the change moves a number
(schemas emitted, test count, bundle size).

**`## Acceptance criteria`** — the ticket's criteria as a checklist. **Leave
genuinely incomplete items unchecked** and name the blocking ticket inline. A
box checked to look finished is the one thing that makes these bodies useless.
Partial credit is stated in the item, not implied by the check:
`- [x] ... — *not round-tripped against a live API, which needs KAN-84*`

**`## Scope`** — draw the boundary explicitly when reviewers would reasonably
expect more. PR #5's *"Scope: request bodies, not responses"* is the model. A
section headed *"improved, not fixed"* is the right home for a related bug you
deliberately did not smuggle in.

**`## QA`** — see below.

**`## Verification`** — concrete, with counts: `15 suites, 106 tests (was 96)`,
`tsc --noEmit exit 0`, `eslint exit 0`. Note anything you could not run and why.

End with the Claude Code footer.

## The QA section

Automation here cannot catch a NativeWind style regression, a missing i18n key,
or a broken empty state. QA steps are what covers that gap, so write them for a
reviewer who has your branch and nothing else.

State the preconditions, then numbered steps with an expected result on each:

```markdown
## QA

**Setup:** `npm run setup && npm run contract`, then `npm run dev`.
Log in as the seeded **TENANT** (`tenant@habitare.local`) — the local seed puts
that account in unit 1A of "Edificio Habitare"; a tenant with no unit renders
blank screens and looks like this bug.

1. Home → **New request**. The category picker lists six options including
   **HVAC** and **Appliance**.
   → Every option shows a translated label and an icon, not a raw enum name.
2. Pick **Appliance**, fill the title, submit.
   → Lands on the detail screen with status **OPEN**. Previously 400ed.
3. Log in as the **MAINTAINER** and open the same request.
   → It appears in the assigned-building list.

**Regression:** submit in **Plumbing** too — the path that already worked.
```

Rules that keep these useful:

- **Name the role.** Tenancy scoping means the same screen differs per role, and
  most bugs here are visible from exactly one of them.
- **Say what it did before** on the failing step, so the reviewer can tell a fix
  from a coincidence.
- **Include one regression step** through the path that already worked.
- **Call out what you did not verify** — device-only paths, push notifications,
  anything needing Firebase config that is not in the repo.
- Credentials: the seeded local accounts are `admin@`, `maintainer@` and
  `tenant@habitare.local`. Passwords are deliberately not committed here; they
  are in local notes, and the reseed procedure drives the real endpoints
  (`POST /api/v1/admin/bootstrap`, then `/admin/users`, `/admin/buildings`).

Skip the QA section only for changes with no runtime surface — a build script, a
CI config. Say so in one line rather than leaving the heading empty.

## Open it

Write the body to a file rather than passing it inline; it contains backticks and
newlines that a shell argument mangles.

```bash
git push -u origin HEAD
gh pr create --title "KAN-<id>: <summary>" --body-file /tmp/pr-body.md
```

Then report the URL. Do not merge — review is someone else's call.
