# Create PR

## Needs

A git repository with changes or commits to publish, and `gh` signed in for any
PR step. Without them, report what is missing and stop.

## Modes

Pick the narrowest mode the request names, and stop when it is done.

| Request                                            | Mode    | Does                                                       |
| -------------------------------------------------- | ------- | ---------------------------------------------------------- |
| "write a commit message", "format this commit"     | message | Draft per `./commit-message.md`. Run no git command.       |
| "commit this"                                      | commit  | Steps 1 and 3, no push.                                    |
| "write the PR body", "refresh the description"     | body    | Draft per `./pr-body.md` and deliver it as that file says. |
| "open a PR", "ship this branch", a workflow caller | publish | Steps 1 to 4.                                              |
| "just a plan"                                      | plan    | Read-only. Present the steps.                              |

An explicit request to open a PR authorizes the branch, commits, push, and PR
for the requested scope. Apply the user's limits and harness permissions.

## Steps

1. **Scope.** Resolve the repository, default base, branch, commits ahead of
   base, staged, unstaged, and relevant untracked changes, and any open PR. Use
   the caller's starting snapshot when there is one; otherwise the scope the
   user gave or the conversation set.
   - Use the current feature branch when its whole PR diff matches the scope. On
     the default branch, or with unrelated commits, prepare
     `rafaeelricco/<slug-from-change>` from the intended base with only the
     scoped changes. Honor an explicit target branch or base.
   - An open PR for the branch: report its URL; update it only when the user or
     caller authorized updates.
   - Leave unrelated changes out when they can be isolated safely, and keep
     their staged and unstaged state. Use another checkout only when allowed.
     An inseparable hunk, unrelated commit, or ambiguous base gets one question
     before anything is published.
2. **Verify.** Run `verify` on the scoped result for behavior changes. Reuse
   evidence that covers the same changes and inputs; verify the isolated
   candidate when excluded changes could affect it. For a change to a shared
   contract, state transitions, or behavior across a process or runtime
   boundary, run `interrogate` on the scoped diff unless the caller already ran
   it on the same candidate. Fix verified in-scope findings and verify again;
   report the rest. A blocked or partial check is reported, and publishing waits
   for an explicit decision.
3. **Commit.** Fewest coherent commits; changes that must land together share
   one. Stage only the intended files or hunks and check each staged diff.
   Write and run each commit per `./commit-message.md`.
4. **Publish.** Check the whole base-to-head diff again; refresh checks on the
   real head if committing changed a verified input. Write the body per
   `./pr-body.md` from that diff and the evidence. Push the feature branch with
   a normal push and open the PR with that body, a title per
   `./commit-message.md`, assignee `@me`, and Ready for review. Pass `--draft`
   only when asked.

## Rules

- Never publish from the default branch, force-push, or rewrite history here,
  because the PR must show exactly the reviewed scope.
- A failed push or PR creation: inspect the remote state before retrying, and
  reuse a push or PR that already landed for the same scope and head, so a
  retry never opens a duplicate.
- Write-set: the PR's branch, its commits, and the PR itself.

## Report

PR URL, branch, base, state (draft or ready), and the verification result.
