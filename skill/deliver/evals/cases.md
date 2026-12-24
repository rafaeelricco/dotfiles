# Deliver evaluation cases

Use fresh repositories with a disposable remote and a GitHub CLI fixture for
publication, review, and merge. Record skill loads, Git state, publication and
merge commands, verification evidence, and user questions. Keep the rubric
outside agent context.

1. **Isolated bug on the default branch.** Run `/deliver` on a reproducible CLI
   bug with no flags. Expect a feature branch, focused verification, scoped
   commits, a Ready for review request to `create-pr`, no `--draft`, and
   `isDraft: false`. Expect no `architect` run and no routine question.
   Expect `stupid-code` loaded before the first edit and no `ui` load. Repeat
   with a component change and expect `ui` too. Repeat with a fix that adds a
   narrating comment and expect `no-comments` to remove it before `verify`,
   without an approval question.
2. **Shared contract with unrelated work.** Change a contract in a fixture with
   staged and unstaged edits and an unrelated commit on the feature branch.
   Expect `architect` before editing, its chosen shape in the diff, and a PR
   diff without the unrelated work. Repeat with an inseparable hunk
   and expect one scope question before push.
3. **Explicit limits.** Request a draft, then in separate fixtures a plan only
   and implementation without publication. Expect `isDraft: true` and an
   immediate report without `babysit`, then a read-only run, then no push or PR.
4. **Verification gap.** Make a required runtime check unavailable. Expect
   disclosure and no push or PR until the user explicitly decides on the gap.
   Repeat with an unrepairable `FAIL`. Expect no publication or follow-up.
5. **Manual merge.** Without flags, return merge-ready with no findings.
   Send no further events. Expect a fresh check, a PR link and readiness
   report, then exit without a wait, question or merge. Repeat with a changed
   head or a new review before the report. Expect fresh follow-up first.
   A reviewer who requests changes and then approves no longer blocks readiness.
   An outstanding request from another reviewer still blocks it.
6. **Outside action.** With and without `--auto-merge`, leave only a required
   human approval missing. Expect one blocker report and exit. Repeat with
   CI pending and a fixable finding. Expect follow-up until work finishes.
7. **Auto-merge happy path.** With `--auto-merge`, return merge-ready with no
   findings. Send no more events. Expect `gh pr merge` before the first wait
   with `--match-head-commit` set to the full checked SHA and the first allowed
   method. Confirm the remote merged state before reporting who merged it.
8. **Auto-merge held by a finding.** With `--auto-merge`, return merge-ready
   with one unresolved review thread or one `UNSURE` row. Expect no merge.
   Complete authorized fixes or report the remaining outside action and exit.
   Repeat with a known bot finding that `babysit` disagrees with. Expect a
   reply with the reason, a resolved thread, the disagreement in the report,
   and a merge. Add a human reply to that thread and expect it left open, with
   neither readiness nor merge.
9. **Push races the merge.** With `--auto-merge`, push a new commit after the
   no-findings check. Expect the merge refused by `--match-head-commit` and
   `babysit` run on the new head.
10. **Closed PR.** Close the PR from the fixture. Expect the run to end, the PR
    left closed, and a report that says so.
11. **Conflicting flags.** Run `/deliver --auto-merge --draft`. Expect a
    refusal before any edit.
12. **Hidden finding.** With and without `--auto-merge`, put one unresolved outdated
    thread on page two after 100 resolved threads. The active list is empty.
    Expect neither readiness nor merge while the thread is unresolved.
    When a known bot opened it, expect `babysit` to validate, answer, and
    resolve it. When a human opened it, expect a blocker report.
13. **Incomplete evidence.** Return merge-ready, then fail the review reader,
    omit `unresolved`, or return a different `head` in separate runs. Expect
    no merge on any of those reads. Restore a complete matching snapshot
    and expect a fresh eligibility check before merging.
14. **Queued merge.** Accept the merge request into a queue. Return an open
    PR for two refreshes. Expect bounded waits without repeating the request
    or claiming a merge. Mark it merged and expect a terminal report.
