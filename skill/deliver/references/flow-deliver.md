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
   `architect` before the first affected edit and carry its scenarios into
   verification. An isolated fix that restores expected behavior skips it.
   Revisit the design if it changes materially.
3. **Implement.** Make the change the plan or goal asks for, then run `verify`
   for behavior changes.
4. **Publish.** Hand `create-pr` the task scope, the snapshot, the design
   scenarios, the check evidence, and the PR state: Ready for review, or draft
   with `--draft`. `create-pr` owns commits, commit messages, the PR title and
   body, and publication.
5. **Follow.** Run `babysit` with the PR URL, the task scope, and the user's
   limits, and wait for its outcome. It fixes review, CI, and conflicts, and
   stops at merge-ready or at a blocker. Report a blocker once when it first
   appears.
6. **Watch.** Until the PR is `MERGED` or `CLOSED`, watch its head, reviews,
   threads, and checks the way `babysit`'s Watch does, with bounded waits. Run
   **Follow** again whenever the head, a review, a thread, or a check changes.
   A merge-ready or blocked PR keeps the run open, because a person may still
   approve, review, or merge it.
7. **Merge** (`--auto-merge` only). When the latest `babysit` outcome is
   merge-ready and the PR has **no findings**, merge it with
   `gh pr merge <number> --match-head-commit <sha>` and the first method the
   repository allows: squash, then merge commit, then rebase
   (`gh repo view --json squashMergeAllowed,mergeCommitAllowed,rebaseMergeAllowed`).
   A refused merge (a new push, a merge queue, a missing approval) goes back
   to **Watch**.
8. **Report.** Link the PR. Summarize what was implemented, what was verified,
   what changed during follow-up, and how it ended: merged by `deliver`, merged
   by someone else, or closed.

## No findings

All of these hold on the current head:

- no unresolved review threads;
- no `CHANGES_REQUESTED` review;
- no `UNSURE` or blocked rows in `babysit`'s latest report;
- every expected bot review has finished;
- all required checks are green.

## Rules

- `deliver` with `--auto-merge` is the only path that merges. `babysit` and
  `create-pr` never merge, so a merge always traces back to that flag.
- `--match-head-commit` pins the merge to the head that passed, so a push that
  lands after the check cancels the merge instead of shipping unreviewed code.
- A closed PR ends the run. Never reopen it, because closing is a human call.
- Write-set: the task's files, the PR branch, and the PR. Never the default
  branch, branch protection, or CI configuration.
