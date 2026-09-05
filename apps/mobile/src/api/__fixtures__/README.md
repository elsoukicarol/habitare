# API response fixtures

Every fixture in this directory is a **real response shape captured from the
running backend**, not a shape inferred from the client's types.

That distinction is the entire point. Before these existed, fixtures were
written from what the client *assumed* the API returned, so the suite could be
fully green while the app crashed against the real server. Two of the
highest-severity bugs found in the QA sweep were invisible to CI for exactly
that reason:

- `stateMachine.test.ts` built schedule proposals with `createdBy`. The API
  returns `proposedBy`. The state machine crashed in production on
  `latestPending?.createdBy.role` while the test passed (KAN-13).
- `envelope.test.ts` asserted `unreadCount` as a sibling of `data`. The API
  nests it *inside* `data`, so `unwrap()` returned `undefined` in reality
  (KAN-22).

## Provenance

These payloads were captured during the QA sweep and recorded verbatim in the
Jira tickets cited on each fixture. They are transcriptions of real traffic,
with ids shortened and personal data replaced.

They are **not** currently regenerated automatically. Once KAN-83 makes the
generated OpenAPI contract carry real schemas, these should be type-checked
against `../types.generated.ts` so drift fails the build (KAN-33 criteria 4
and 5). Until then, the guard is human review against the cited ticket.

## Rule

When you touch a fixture, change it to match what the server actually sends —
never to match what the client wants to receive. If a test only passes after
you edit the fixture away from real traffic, the bug is in the client.
