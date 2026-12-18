---
name: no-comments
description: >
  Have a fresh reviewer that did not write the code delete comments in scope,
  fix the accepted findings at the root, and offer type, test, or lint
  encodings for constraints the comments claimed. Use for /no-comments or
  before review.
disable-model-invocation: true
requires: architect why
---

# No comments

Skill-local: `./references/*` only.

Use an independent reviewer for deletions. The parent owns code changes and
decisions about constraints.

## Scope

Use the caller's files or diff. Otherwise use the current diff against the base
branch, default `main`, including the working tree.

## Steps

1. Spawn one fresh agent with
   [the reviewer brief](./references/comment-sicko.md) and the scope. Its
   output location is the scoped files. Do not restate its rules.
2. Check the report against the diff and the brief. Reject changes outside
   scope, application edits, protected deletions and unsupported flags.
   Undo only the reviewer's changes from a rejected pass. Preserve prior work.
   Rerun once with the failure named. On a second rejection, restore those
   edits, report the gap and stop. Trace uncertain claims through their symbols
   or the `why` skill. Keep unresolved directives and constraints in place.
3. Check for missed suppressions. Keep tool instructions intact during cleanup.
   For each correctness or safety suppression, fix the underlying issue before
   removing it and rerun the affected check without it. Restore the suppression
   if the check fails or cannot run.
4. Fix accepted `MUST KILL` findings at the source, in scope. For a new design,
   run the `architect` skill once on the accepted set, then implement the
   smallest change that addresses the cause. Report anything outside scope.
5. Keep external constraints. For each remaining constraint, offer a type,
   runtime check, test or lint and wait for approval. Unattended runs need
   approval up front. Delete the comment only after demonstrating that the
   check rejects a violation and passes on the intended behavior. If approval,
   scope or proof is missing, keep the comment and report the open constraint.
6. Report deletions, restorations, reruns, design decisions, fixes, proposed
   and verified checks, retained constraints and open work.
