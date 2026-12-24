# Deliver

## Needs

- A task: a proposed plan or a goal clear enough to verify. A vague goal gets
  one question before any edit.
- A git repository with a GitHub remote and `gh` signed in. Without them,
  report what is missing and stop.
- Reject `--auto-merge` with `--draft` before editing. A draft cannot merge.

`/deliver <task>` authorizes implementation, commits, push, opening the PR, and
in-scope fixes pushed to its branch. Only `--auto-merge` authorizes a merge.
Honor narrower user instructions: a plan-only request stays read-only, and
"implement, don't publish" stops after **Implement**.

## Steps

1. **Snapshot.** Record the starting branch, base, HEAD, commits ahead of base,
   and staged, unstaged, and relevant untracked work. `create-pr` needs it to
   keep unrelated work out of the PR.
2. **Design gate.** When the task changes a shared contract, a state
   transition, a source of truth, or a process or runtime boundary, run
   `architect` before the first affected edit and build the shape it picks.
   An isolated fix that restores expected behavior skips it.
   Revisit the design if it changes materially.
3. **Implement.** Make the change the plan or goal asks for. Load `stupid-code`
   before writing application code and `ui` before writing motion or interface
   code. The repository's own conventions win where they differ. When the diff
   adds or changes code comments, read `no-comments/SKILL.md` and follow it on
   the task's diff; reading works where the skill is explicit-only. Do not wait
   for its approvals: keep the constraint comments and report its offers.
   Then run `verify` for behavior changes.
4. **Publish.** Hand `create-pr` the task scope, the snapshot, the chosen
   design, the check evidence, and the PR state: Ready for review, or draft
   with `--draft`. `create-pr` owns commits, commit messages, the PR title and
   body, verification gate and publication. Continue only after publication
   succeeds. For a draft, go straight to **Report**.
5. **Follow.** Run `babysit` with the PR URL, scope and user limits. Record
   its outcome and full checked head SHA. Report each blocker once.
6. **Decide** before waiting. Refresh the PR, reviews, threads and checks.
   - On `MERGED` or `CLOSED`, go to **Report**. If the head, readiness,
     reviews, threads or checks changed, discard stale decisions and repeat **Follow**.
   - While queued, use bounded Watch waits and refresh without resubmitting.
   - Let `babysit` finish pending automation and authorized fixes. When only
     outside action remains, go to **Report** with the blocker and who can resolve it.
   - Require a merge-ready outcome and **No findings** below. Retry incomplete
     reads through `babysit`. If either condition fails, repeat **Follow** for
     new work or go to **Report** with the remaining blocker.
   - Without `--auto-merge`, go straight to **Report** as **ready for manual
     merge**. Do not wait or ask for confirmation.
   - If a previous merge refusal still applies, report the blocker and finish.
   - With `--auto-merge`, run
     `gh pr merge <number> --match-head-commit <checked-sha>` with the first
     allowed method (`--squash`, `--merge`, `--rebase`) from
     `gh repo view --json squashMergeAllowed,mergeCommitAllowed,rebaseMergeAllowed`.
     Repeat **Decide** immediately after each attempt.
7. **Report** and finish. Link the PR and state its outcome. Summarize implementation,
   verification and follow-up. Identify who merged it only when confirmed.

## No findings

Use a fresh, complete snapshot for the same open, ready and mergeable PR
that `babysit` checked. Missing or incomplete evidence blocks readiness and merge.

- Read the review snapshot per `babysit/references/gh-recipes.md`. Require
  `review_state.py` exit 0, all fields present, and `head` equal to both the
  checked SHA and current remote head. Require an empty `unresolved` array.
  Outdated threads count even when `active` is empty.
- Require no outstanding `CHANGES_REQUESTED` review and no `UNSURE` or blocked rows in
  the latest `babysit` report.
- Confirm every expected bot review finished, all required checks are green
  on that SHA, and no GitHub merge gate remains.

## Rules

- `deliver` with `--auto-merge` is the only path that merges. `babysit` and
  `create-pr` never merge, so a merge always traces back to that flag.
- `--match-head-commit` pins the merge to the head that passed, so a push that
  lands after the check cancels the merge instead of shipping unreviewed code.
- A closed PR ends the run. Never reopen it, because closing is a human call.
- Write-set: the task's files, the PR branch, and the PR. Never the default
  branch, branch protection, or CI configuration.
