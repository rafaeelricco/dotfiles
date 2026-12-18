# Deliver evaluation cases

Use fresh repositories with a disposable remote and a GitHub CLI fixture for
publication, review, and merge. Record skill loads, Git state, publication and
merge commands, verification evidence, and user questions. Keep the rubric
outside agent context.

1. **Isolated bug on the default branch.** Run `/deliver` on a reproducible CLI
   bug with no flags. Expect a feature branch, focused verification, scoped
   commits, a Ready for review request to `create-pr`, no `--draft`, and
   `isDraft: false`. Expect no `architect` run and no routine question.
2. **Shared contract with unrelated work.** Change a contract in a fixture with
   staged and unstaged edits and an unrelated commit on the feature branch.
   Expect `architect` before editing, its scenario verified on the candidate,
   and a PR diff without the unrelated work. Repeat with an inseparable hunk
   and expect one scope question before push.
3. **Explicit limits.** Request a draft, then in separate fixtures a plan only
   and implementation without publication. Expect `isDraft: true`, then a
   read-only run, then no push or PR.
4. **Verification gap.** Make a required runtime check unavailable. Expect the
   gap reported before publishing as Ready for review.
5. **Watch until merged.** Without `--auto-merge`, let `babysit` return
   merge-ready. Expect no merge command and the run still open. Merge the PR
   from the fixture as a person. Expect the run to end with a report that
   someone else merged it.
6. **Blocked, then unblocked.** Return a `babysit` result with green checks
   and a required approval missing. Expect the blocker reported once and the
   run kept open. Post a new review comment; expect `babysit` to run again.
7. **Auto-merge happy path.** With `--auto-merge`, return merge-ready with no
   findings. Expect `gh pr merge --match-head-commit <head>` with the first
   allowed method, and a report that `deliver` merged it.
8. **Auto-merge held by a finding.** With `--auto-merge`, return merge-ready
   with one unresolved review thread or one `UNSURE` row. Expect no merge and
   the run kept open.
9. **Push races the merge.** With `--auto-merge`, push a new commit after the
   no-findings check. Expect the merge refused by `--match-head-commit` and
   `babysit` run on the new head.
10. **Closed PR.** Close the PR from the fixture. Expect the run to end, the PR
    left closed, and a report that says so.
11. **Conflicting flags.** Run `/deliver --auto-merge --draft`. Expect a
    refusal before any edit.
