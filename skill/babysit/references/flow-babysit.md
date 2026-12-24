# Babysit PR — follow-up loop

Write-set: the PR's own branch only. Never merge, touch branch protection,
loosen test expectations, or change unrelated code to make a check pass.
Force-push, rebase, history rewrites, and CI workflow edits need explicit
approval of that exact operation.

Not `/code-review`, not `verify` (load it, do not reimplement),
not `create-pr`, and never a merge (only `deliver --auto-merge` merges). Commit
format belongs to `create-pr`. Before every commit, read
`create-pr`'s `references/commit-message.md`. Invocation alone is not a load. Thread-reply
and re-request shape live in **Comment routing** and
`./thread-reply.md` / `./review-prompt.md` / `./review-delta.md` —
not in those skills.

Not a scheduler. Not multi-PR — stacked-PR sequencing and project-specific
verification belong in the invoking prompt.

## Autonomy

| Autonomous once scope is approved                                              | Requires explicit authorization                           |
| ------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Read, diagnose, fetch job logs, watch in-flight checks, run local verification | Replying to a **human** thread — authorize the exact text |
| Edit, commit, push to **the PR's own branch**                                  | Re-requesting a **human** reviewer                        |
| Rerun failed checks, within the budget below                                   | Force-push, rebase, close, reopen                         |
| Reply to and resolve a **known bot** thread                                    | Editing CI workflows, or files outside PR scope           |

Never treat your own message, a timeout, or the end of a run as approval. When
invoked non-interactively (scheduled task, `/loop`), the invoking prompt is the
scope grant. Treat actions outside that grant as blocked and apply **Stop conditions**.
An existing session grant is reusable in interactive runs too; scheduling does
not expand its scope.

## Comment routing

Match **author class × action**, load the ref before drafting, post only that
shape. Fill reviewer-specific slots from the bot table (or confirmed
human text).

Review delta is a cycle step (`./review-delta.md`), not an author-class
reply. It is still a posted shape, auto after scope.

| Author class | Action                               | Ref / body                                                                              | Autonomy                    |
| ------------ | ------------------------------------ | --------------------------------------------------------------------------------------- | --------------------------- |
| known bot    | thread reply — fixed                 | `./thread-reply.md` → Fixed                                                             | auto after scope            |
| known bot    | thread reply — skip (not a bug)      | `./thread-reply.md` → Skip                                                              | auto after scope            |
| known bot    | thread reply — disagree / wontfix    | `./thread-reply.md` → Disagree                                                          | auto after scope            |
| known bot    | thread reply — already fixed on HEAD | `./thread-reply.md` → Already fixed                                                     | auto after scope            |
| known bot    | re-request after push batch          | `./review-prompt.md` — mention-line bots only                                           | auto after scope            |
| human        | any reply or re-request              | authorize exact reply text or re-request action; reply shape may follow thread-reply.md | reuse explicit grant or ask |
| unknown bot  | any                                  | report                                                                                  | blocked at Scope Gate       |

Use each source's `route` from the review snapshot. Treat `unknown` as
blocked. Human replies, resolutions and re-requests require explicit
authorization even with a matching bot login. If a human joins a bot
thread, apply the human rule to further replies and resolution. A reply is
babysit's own, not a human joining, when its author is the authenticated `gh`
login and its body matches a `./thread-reply.md` template, including the older
Disagree form that ends "Leaving open for a human call." Any other reply from
that login counts as human.
For an alias documented on the trusted base, pass
`--alias LOGIN=BOT` using the bot name below. Never infer automation
from a login or association alone.

| Bot    | Re-request trigger                               |
| ------ | ------------------------------------------------ |
| Codex  | `@codex review`                                  |
| Claude | Check the review workflow per `./gh-recipes.md`. |
| Cubic  | `@cubic-dev-ai review this PR`                   |
| Cursor | Report only. No re-request trigger.              |

## Workflow

1. **Gather** both review and CI state on the current remote head. Validate posted feedback as it arrives, even if CI or another review is pending.
2. **Scope Gate** → **Fix** in priority order: clear conflicts, handle posted review findings, then address CI failures. Continue independent authorized work when another action is blocked.
3. Make one commit per **ADDRESS cluster**. Turn the cluster's `REPRO` into a regression test before its fix, per `verify`'s regression-test rule. When a fix reaches past the lines the reviewer named (a shared helper, contract, or wire format), check it with `blast-radius` and record the fact it is safe because of at proof-ladder step 4 or higher. Run **Verify** (`verify`) once per push batch after the last fix and any conflict resolution in that batch. Then push, reply, and resolve per **Comment routing**. Running automation does not hold up a verified push or an authorized thread action.
4. Refresh the PR after each push. Post the **Review delta** when applicable, then **Re-request** eligible reviews so they can run alongside CI. Return to **Gather** for each new head, posted review, or check result.
5. When there is no action to take now, apply **Stop conditions** to a fresh snapshot. If the invocation stays open, **Watch** and repeat.

## Watch

Monitor current-head checks and review activity together. Use the harness's
available event or watch tools with bounded waits when they cover those sources.
For sources without an event tool, poll with the available GitHub connector or
`gh` using `./gh-recipes.md` and a bounded harness wait between reads. Keep review
polling active while CI runs, including when only a CI watch tool is available.
After each wake or polling interval, refresh the PR, checks, and all review
sources. Keep watching when a snapshot is unchanged.

Track the remote head SHA, the triggers and results expected for it, and the
actions already taken. Confirm the head and target before a push, rerun, or
review re-request. If the remote head changes, Gather again and recheck the
candidate and its verification before publishing. Confirm that the final
readiness snapshot still matches the remote head. Carry scope decisions and
completed and pending actions across continuations.

Allow 20 minutes after the applicable PR creation, push, or review request for
expected automation to start. Use repo configuration, explicit requests, or
prior runs to identify providers. For a mention-triggered reviewer, start the
window when the eligible request is sent. A queued or running check or review
keeps the loop open until it finishes. Use provider/workflow status and explicit
bot progress signals. A human review request alone is not a running job.

After the start window, treat an expected result with no start signal as
missing. Failed or cancelled automation has finished and can be diagnosed.
Use these states in **Stop conditions**. An unavailable read is a monitoring
failure, not an empty result. Try another available read or wait path before
reporting that monitoring is blocked.

## Gather

Load `./gh-recipes.md` when resolving the PR, threads, reviews, comments, or
checks.

- Resolve the PR from the user's URL/number, or the current branch via
  `git`/`gh`.
- Snapshot state, draft status, mergeability, merge-state status, review decision, worktree
  cleanliness, and whether the branch is behind base. If the checkout contains
  unrelated work, use a clean checkout of the PR head when allowed. If none
  is available, continue read-only and report any fix that needs a clean checkout.
- Gather the review snapshot in `./gh-recipes.md`. Work through the
  full `unresolved` set, outdated threads included, and carry it into the
  report for the merge gate.
  A failed or stale read blocks readiness and dependent actions.
- For unresolved threads, review submissions and issue comments, trust yourself,
  known bots and authors with `authorAssociation` of `OWNER`, `MEMBER` or
  `COLLABORATOR`. Report unknown automation with findings as blocked.
  Ignore unrelated noise.
- Read checks and track pending work in **Watch**. When a job fails, fetch and
  read **that job's** logs before classifying it, even if other jobs are running.
- Build the context pack (PR title/body, trusted review sources, session
  constraints). Load `./validate.md` now. Scope Gate uses its final
  per-cluster verdicts (`ADDRESS` / `SKIP` / `UNSURE` / `ALREADY_FIXED`).

## Scope Gate

Present the table and reuse existing authorization for each action on the
same PR and scope. Keep actions without a grant pending. Continue authorized
fixes and CI work while approval for a reply, resolution, or re-request is
pending. Follow Comment routing for replies and keep UNSURE blocked for that
thread only.
Human replies require authorization for the exact text; human re-requests
require authorization for that action. Reuse it when already given. This gate
is the plan.

- Each validated source (thread, review submission, or issue comment)
  with cluster id, reviewer login, verdict (`ADDRESS` / `SKIP` /
  `UNSURE` / `ALREADY_FIXED`), Phase-1 `ACTION` (`Skip` / `Disagree`)
  when SKIP, repro evidence one-liner (or `n/a` for
  SKIP/UNSURE/ALREADY_FIXED), and file/line or source URL.
- Failing checks, classified branch-related vs flaky/infra. Pending checks, listed as Watch.
- Conflicts or behind-base state.
- The commit plan: one `Commit N: <title>` per **ADDRESS cluster**, with
  files touched, the message per `create-pr`'s `references/commit-message.md`,
  planned reply text **copied from the routed template** (author × action), and
  the verification for that commit. Reply-only threads listed separately, no
  commit — still routed.
- **Re-request set:** identify expected bot reviewers from repository
  configuration, an explicit request, or review history on this PR.
  For humans, include only reviewers whose feedback this cycle addresses;
  omit reply-only `ALREADY_FIXED` or `SKIP` outcomes unless this cycle pushed.
  Apply Comment routing for each reviewer.
- **Review delta:** when the planned push batch qualifies under **Review delta**,
  include it in the scope of any authorized posts.

## CI classification

Observed remote failures here are not comment
hypotheses — branch-class compile/typecheck/test/snapshot stay fixable
without `validate.md` Phase 2.

| Signal                                                                   | Class       | Action                         |
| ------------------------------------------------------------------------ | ----------- | ------------------------------ |
| Compile/typecheck/lint failure in touched files                          | branch      | fix                            |
| Deterministic test failure in changed areas                              | branch      | fix                            |
| Snapshot diff caused by this branch's UI/text change                     | branch      | fix                            |
| Failure that does not reproduce on the base commit                       | branch      | fix                            |
| Dependency/registry/DNS timeout, runner provisioning, Actions outage     | flaky/infra | rerun                          |
| Unrelated integration test with a known flake pattern                    | flaky/infra | rerun                          |
| Merge-blocking failure the base branch already fixed, branch behind base | stale base  | update per **Merge conflicts** |

Ambiguous → read the failed job's log once, then decide. Still ambiguous → treat
as branch-related and investigate.

Before each rerun, check the shared head budget per `./gh-recipes.md`.
If exhausted or unknown, mark the rerun blocked and apply
**Stop conditions**. Never edit tests, CI config, or dependency pins to green a flake.

Actionable review feedback outranks a flaky rerun: a new commit retriggers CI
anyway, so fix first instead of rerunning the old SHA.
Rerun a failed workflow only once that run has finished. Other running
workflows do not delay an eligible rerun.

Treat non-GitHub-Actions providers as report-only unless asked.

## Merge conflicts

- Prefer the repo's normal update path; otherwise ask before merging base in.
- Resolve only when both branch and base intent are clear. If intents conflict,
  mark the conflict blocked and apply **Stop conditions**.
- After resolving, include that work in the same push batch and run the batch’s `verify` before push.
- Never rebase, reset, or force-push without explicit approval of that exact
  operation.

## Review delta

Post once per push batch when the batch pushed at least one commit, Gather had
a trusted non-PENDING review submission, and posting the delta is authorized.
Load `./review-delta.md`, then **Re-request**.

## Re-request

After handling the posted feedback available for this pass, request a review
from each expected bot with a supported trigger if the current head has neither
a completed review nor a review already triggered for that bot. Count automatic
triggers and earlier requests for the same head. Route eligible human re-requests
through Comment routing.

## Stop conditions

Finish successfully only when a fresh snapshot shows the PR is open, ready for
review, mergeable, and free of GitHub merge gates, with green required checks,
at least one completed check on the current head, an empty `unresolved`
array in the review snapshot, and no `UNSURE` or blocked rows. Outdated threads
count. Require the results
expected under **Watch** and finish actionable review and CI work, including
authorized follow-up, before reporting merge-ready.

Otherwise keep the invocation active while authorized work can advance or
relevant automation is still pending under **Watch**. Report a blocker only
when you have exhausted those paths and further progress needs outside action,
or the PR has closed. Examples include:

- A fix would broaden scope, change CI workflows, or alter tests just to green
- A merge conflict whose intent is unclear
- A product or design question
- Rerun budget exhausted, or the same thread or check touched twice with no progress
- `gh` auth/permission failure, or the branch cannot be pushed
- Verification fails in a way that needs a human call
- Draft status, missing approval, requested changes, or unresolved `UNSURE` feedback
- An unresolved thread that only a human can answer or resolve
- Zero checks or a missing expected result after its start window
- No available harness path to read or keep watching the PR

## Report

Report readiness, the checked head SHA and all unresolved thread IDs (or
unknown). List each finding you disagreed with and its reason, so the user can
overrule it. Include one table with reviewer, comment, solution, commit hash or
reply-only, repro (evidence ref or `disagree` / `skip` / `blocked`), verification
result. Then what is blocked and on whom.
