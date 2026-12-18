# Deliver

## Needs

- A task: a proposed plan or a goal clear enough to verify. A vague goal gets
  one question before any edit.
- A git repository with a GitHub remote and `gh` signed in. Without them,
  report what is missing and stop.
- Flags: `--auto-merge` and `--draft`. Both together are refused before any
  edit, because a draft PR never becomes merge-ready and the run would never
  end.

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
3. **Implement.** Make the change the plan or goal asks for, then run `verify`
   for behavior changes.
4. **Publish.** Hand `create-pr` the task scope, the snapshot, the chosen
   design, the check evidence, and the PR state: Ready for review, or draft
   with `--draft`. `create-pr` owns commits, commit messages, the PR title and
   body, and publication. Respect its verification gate. Start follow-up only
   once publication succeeds.
5. **Follow.** Run `babysit` with the PR URL, task scope and user limits.
   Record its outcome and the full remote head SHA it checked. Report each
   blocker once when it appears.
6. **Watch.** Enter this loop immediately after **Follow**, before waiting.
   - Refresh the PR. On `MERGED` or `CLOSED`, go to **Report**. If the head,
     readiness, reviews, threads or checks changed, repeat **Follow** on the
     new state. Discard stale merge decisions.
   - Skip the merge step while queued or until the reason for a refusal
     changes. With `--auto-merge` and a merge-ready outcome, check
     **No findings** now.
     If every condition holds, run
     `gh pr merge <number> --match-head-commit <checked-sha>` with the first
     allowed method (`--squash`, `--merge`, `--rebase`) from
     `gh repo view --json squashMergeAllowed,mergeCommitAllowed,rebaseMergeAllowed`.
     Return to the refresh step immediately after the attempt, including on
     refusal.
   - If still open with no action available, use `babysit`'s bounded Watch
     waits and refresh again. Keep watching even when blocked or awaiting
     a human merge.
7. **Report.** Link the PR. Summarize what was implemented, what was verified,
   what changed during follow-up, and whether it merged or closed. Identify
   who merged it when confirmed.

## No findings

Use a fresh, complete snapshot for the same open, ready and mergeable PR
that `babysit` checked. Missing or incomplete evidence blocks the merge.

- Read the review snapshot per `babysit/references/gh-recipes.md`. Require
  `review_state.py` exit 0, all fields present, and `head` equal to both the
  checked SHA and current remote head. Require an empty `unresolved` array.
  Outdated threads count even when `active` is empty.
- Require no `CHANGES_REQUESTED` review and no `UNSURE` or blocked rows in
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
