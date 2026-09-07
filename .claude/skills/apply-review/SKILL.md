---
name: apply-review
description: Implement the findings that the senior-reviewer agent recorded in .claude/review/findings.md, then re-run the gates and report what was fixed, skipped and why. Use after self-review, or when asked to act on, apply or fix review findings.
---

# Apply review findings

Takes `.claude/review/findings.md` and turns the accepted findings into code.
The findings file is the input; leaving it accurate is part of the job.

If the file is missing, run `/self-review` first — do not review and fix in one
pass. The separation is the point: the reviewer reads the diff cold, and folding
the two together loses that.

## Order

1. **Blockers**, in the order listed. These gate the PR.
2. **Improvements** the author accepted.
3. **Nits**, only if explicitly asked.

Confirm the scope with the author before starting if they have not already
chosen. Never apply everything by default — improvements often overlap with work
they have deliberately deferred.

## For each finding

1. **Re-read the code.** The finding names a `file:line`. Open it and confirm
   the problem is still there and still described correctly. The agent can be
   wrong about intent — it reviewed the diff without the conversation behind it.
2. **If the finding is wrong, do not implement it.** Mark it
   `status: rejected` with a one-line reason and tell the author. A wrong
   finding implemented faithfully is worse than one ignored.
3. **Apply the stated fix**, not a larger refactor you thought of on the way. If
   the right fix is bigger than the finding describes, say so and get agreement
   before expanding it.
4. **Update the status** in `findings.md` immediately: `fixed`, `rejected` or
   `deferred` with a reason. A stale findings file is how a blocker gets lost.

## Guard against the recurrence

A blocker that a test could have caught should leave a test behind. This repo's
model is `features/requests/__tests__/categories.test.ts` — it asserts every
category has both an icon and a translated label, which is the shape of guard
that would have caught KAN-82 before it shipped.

If the finding was a new hand-written enum union, add it to `PAIRS` in
`.claude/skills/enum-parity/check.mjs` in the same change. That is what makes it
permanent rather than fixed-once.

## Verify

```bash
bash .claude/skills/preflight/run.sh
```

Re-run after the last fix, not after each one. If a fix changed a DTO or
controller, `npm run contract` first — a stale local contract fails mobile
typecheck for reasons unrelated to your change.

**Fixes that touch runtime behaviour need a QA step**, not just a green
preflight. Note what a reviewer should click; `/open-pr` will ask for it.

## Report

Say what changed, in this shape:

- Blockers: `<n>` fixed, `<n>` rejected (with the reason)
- Improvements: `<n>` fixed, `<n>` deferred
- Gates: the preflight summary line
- Anything a human still has to verify by hand

Then re-run `/self-review` if the fixes were substantial — new code deserves the
same pass. For a one-line fix, go straight to `/open-pr`.
