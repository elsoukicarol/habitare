---
name: self-review
description: Review your own branch as a senior engineer would before it becomes a PR — runs the automated gates, then dispatches the senior-reviewer agent to produce classified blockers and improvements in .claude/review/findings.md. Use before opening a PR, before pushing a branch, or when asked to check work over before sharing it.
---

# Self-review

The gate between "it works on my machine" and a PR someone else has to read.
Two stages, cheapest first: the automated checks, then a human-grade read of the
diff by the `senior-reviewer` agent.

## 1. Confirm there is something to review

```bash
git branch --show-current
git diff main...HEAD --stat
git status --short
```

- **On `main`?** Stop and branch first — `KAN-<id>-<kebab-summary>`.
- **Uncommitted changes?** Commit them. The agent reviews `main...HEAD`, so
  anything unstaged is invisible to it.
- **Empty diff?** Nothing to review. Say so and stop.

## 2. Run the automated gates

```bash
bash .claude/skills/preflight/run.sh
```

**Fix failures before dispatching the agent.** A review of code that does not
typecheck wastes the pass — half the findings will be downstream of the break.
Known-failure baselines are in the `preflight` skill; check a red run against
them before treating it as yours.

## 3. Dispatch the reviewer

Launch the `senior-reviewer` agent via the Agent tool with
`subagent_type: "senior-reviewer"`. Give it the branch name, the merge-base, and
any context it cannot read from the diff — the ticket, what you deliberately
left out, anything you already know is a follow-up.

It reviews `main...HEAD`, verifies each claim against the real files, and writes
`.claude/review/findings.md`. That path is gitignored; it is a working note, not
an artifact.

If the Agent tool reports `senior-reviewer` is not a known agent type, the
session started before `.claude/agents/senior-reviewer.md` existed — agents are
registered at session start. Restart Claude Code and it resolves. Do not fall
back to reviewing the diff yourself in the main thread: the point of the
separate agent is that it reads the diff without the conversation that produced
it, and an author reviewing their own reasoning finds much less.

Run it in the background and pick the results up when they land, unless the user
is waiting on the verdict to decide something right now.

## 4. Triage with the author

Read the findings file and put the verdict in front of the user plainly:

- **Blockers** — name each one and what it breaks. These gate the PR.
- **Improvements** — list them; the author decides which are in scope.
- **Nits** — mention the count, not the contents, unless asked.

Do not silently start fixing. The author may know a finding is wrong, or already
filed, or deliberate. **A finding is a claim, not an instruction** — the agent
read the diff without the conversation behind it, and it can be wrong about
intent. Say so when you disagree with one.

## 5. Hand off

Once the author has chosen what to act on:

```
/apply-review
```

That skill implements the accepted findings and re-runs the gates. When it
comes back clean, `/open-pr`.

**Blockers gate the PR.** If the author wants to open anyway, that is their call
— but the PR body must say which blocker is outstanding and why, under a
`## Known issues` heading. A blocker that is silently dropped is worse than one
that was never found.

## Scope

This is a Habitare-aware pass: tenancy scoping, half-finished vertical slices,
unmapped enum unions, hand-written response shapes, migration safety. For a
broader generic correctness sweep, `/code-review` is available and complements
this rather than replacing it.
