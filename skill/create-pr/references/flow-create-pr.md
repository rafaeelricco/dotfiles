# Create PR

## Modes

Pick the narrowest mode the request names, and stop when it is done.

| Request                                            | Mode    | Does                                                       |
| -------------------------------------------------- | ------- | ---------------------------------------------------------- |
| "write a commit message", "format this commit"     | message | Draft per `./commit-message.md`. Run no git command.       |
| "write a PR title"                                 | title   | Return only the title per `./commit-message.md`.           |
| "commit this"                                      | commit  | Steps 1 and 3 on the current branch, no push.              |
| "write the PR body", "refresh the description"     | body    | Draft per `./pr-body.md` and deliver it as that file says. |
| "open a PR", "ship this branch", a workflow caller | publish | Steps 1 to 4.                                              |
| "just a plan"                                      | plan    | Read-only. Present the steps.                              |

Draft text offline from supplied context. Ask for missing details when needed.
Commits require a local repository. Publishing or editing a PR requires
authenticated `gh` and a successful lookup of the target repository and PR
state. If the lookup fails, report the blocker before any push or PR write.

An explicit request to open a PR authorizes the branch, commits, push, and PR
for the requested scope. Apply the user's limits and harness permissions.

## Steps

1. **Scope.** Resolve the repository, default base, branch, commits ahead of
   base, staged, unstaged, and relevant untracked changes. For publication,
   check for an open PR on the branch. Use the caller's starting snapshot
   when available. Otherwise use the scope set by the conversation.
   - To commit only, stay on the current branch, including the default branch.
     Create or switch branches only when asked.
   - To publish, use the current feature branch when its whole PR diff matches the
     scope. On the default branch, or with unrelated commits, prepare
     `rafaeelricco/<slug-from-change>` from the intended base with only the
     scoped changes. Honor an explicit target branch or base.
   - For an open PR, report its URL. Without authorization to update it, stop
     publication. With authorization, reuse it and preserve its draft or
     ready state unless explicitly asked to change it.
   - Leave unrelated changes out when they can be isolated safely, and keep
     their staged and unstaged state. Use another checkout only when allowed.
     An inseparable hunk, unrelated commit, or ambiguous base gets one question
     before anything is published.
2. **Verify.** Run `verify` on the scoped result for behavior changes. Reuse
   evidence that covers the same changes and inputs; verify the isolated
   candidate when excluded changes could affect it. For a change to a shared
   contract, state transitions, or behavior across a process or runtime
   boundary, run `interrogate` on the scoped diff unless the caller already ran
   it on the same candidate. Fix verified in-scope findings and verify again.
   Report the rest. Apply the following decisions on every verification,
   including after committing.
   - `PASS` clears the verification gate for the checked inputs.
   - `FAIL` stops publication. Fix within scope and reverify, or report the
     failure and stop. A known failure cannot be accepted as a coverage gap.
   - `PARTIAL` or `BLOCKED` pauses publication. Report the missing evidence
     and wait for an explicit decision on that gap.
3. **Commit.** Fewest coherent commits; changes that must land together share
   one. Stage only the intended files or hunks and check each staged diff.
   Write and run each commit per `./commit-message.md`.
4. **Publish.** Check the whole base-to-head diff again. Repeat step 2 if
   committing changed a verified input. Recheck the remote PR state before a
   normal push to the feature branch. If it changed, repeat step 1. For a new
   PR, use `gh pr create --body-file` with the body from `./pr-body.md`, a title per
   `./commit-message.md`, and assignee `@me`.
   Use the state requested by the user, then the workflow caller, then the
   host default. If none is set, use draft. Pass `--draft` for draft PRs.

## Rules

- Never publish from the default branch, force-push, or rewrite history here,
  because the PR must show exactly the reviewed scope.
- A failed push or PR creation: inspect the remote state before retrying, and
  reuse a push or PR that already landed for the same scope and head, so a
  retry never opens a duplicate.
- Write-set: to publish, the PR's branch, its commits, and the PR itself. To
  commit only, the current branch.

## Report

For publication, report the PR URL, branch, base, observed state (draft or
ready), and verification result.
