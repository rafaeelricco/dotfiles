# Review delta

Posted handoff of the review loop. Load when **Workflow** names this
step. Not Report. Post with `gh pr comment` from
`./gh-recipes.md`.

## When

Follow **Review delta** in `./flow-babysit.md`.

## Rounds

Use the refreshed review snapshot after the push and replies. Skip empty or
boilerplate submissions per `./validate.md` Phase 0. Use all `threads` for
finding text and replies. Keep outdated threads with a disposition reply.
Skip unresolved outdated threads without one.

Order reviews by `submittedAt`. Group by review ID and use the inline
comment's `pullRequestReview.id` to attach it to its submission. For issue
comments use the latest same-login submission at or before `createdAt`.
Use a login-only section when no submission matches. Get the commit SHA
from the matched review's `commit.oid` when available.

Disposition per finding, from the push batch's Scope Gate and later
Fixed / Already-fixed / Disagree / Skip replies (`createdAt` > source):

- **Fixed `<hash>`** — ADDRESS commit in the batch, or a Fixed /
  Already-fixed reply; omit `<hash>` when that reply had none
- **Skipped** — SKIP / Skip reply; resolved
- **Not applying** — SKIP / Disagree reply; resolved, or left open when a
  human is in the thread
- **Unanswered** — no such reply (includes UNSURE)

A later review that only restates an unanswered finding stays under
the original section.

## Shape

Fill slots; do not change structure. Login-only section omits
`on `<sha7>`` — do not invent a `commit.oid`. No test-pass claims. Echo reviewer P-labels in the
header only when the review itself used them; ignore them for routing.
One bullet per finding: problem + action + how + outcome. Do not paste
the same sentence onto two findings. Unanswered has
no action — problem + how it still fails + outcome. Hash at the end
in parens; omit it when unknown.

```text
**<login> on `<sha7>` — <k> findings**
**<login> — <k> findings**
- <problem>, so <action>; <how>, and <outcome> (`<hash>`).
- <problem>, so we skipped; <reason>, and the thread is resolved (`<path>`).
- <problem>, so we did not apply; <reason>, and the thread <is resolved | stays open> (`<path>`).
- <problem>: <how it still fails>, so <outcome> (`<path>`).
```

Oldest section first. Omit an empty bullet group.

## Post

One `gh pr comment` (`--body-file` is fine). Then **Re-request**.
Never merge this body into `review-prompt.md` — that comment's first
line must stay `<mention-line>`.
