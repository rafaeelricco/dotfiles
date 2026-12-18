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

Spawn Comment Sicko and act on its accepted findings. Defer to its fresh
perspective.

## Scope

Use the caller's files or diff. Otherwise use the current diff against the base
branch, default `main`, including the working tree.

## Steps

1. Spawn one fresh agent with
   [the Comment Sicko brief](./references/comment-sicko.md) and the scope. Its
   output location is the scoped files. Do not restate its rules.
2. Inspect its report and diff. Reject application-code edits, scope escapes,
   deletions of comments its exception list protects, misstated `MUST KILL`
   reasons, and flags that treat kept intentional code as guilty. Reshape flags
   on surprises in our own code stay actionable; do not restore those comments.
   A keep survives only with proof that it is about something we cannot change.
   Audit scoped lint and type-checker suppressions it missed: correctness or
   safety suppressions stay actionable `MUST KILL`s. Restore a deletion only
   with an exact exception and scoped proof. Before accepting a thin
   `IMPORTANT` or `do not remove` kill or keep, trace its symbol or run the
   `why` skill on it. If a kill is ambiguous, do not restore. If a keep is
   refuted or still ambiguous, delete it. Revert and rerun one rejected report
   with the failure named. Reject a second, report it open, and fail.
3. Fix trivial accepted flags directly: delete a dead path, drop a parameter,
   or use the real API. If any fix needs a new shape, run the `architect` skill
   once for the accepted set and the code around it, and stop at the sketch.
4. Implement the smallest fix at the root cause, in scope. Remove every named
   workaround and never add a guard for the symptom. If the root cause is out
   of scope, land the smallest in-scope fix and report the rest open.
5. Constraint comments say `do not remove`, `do not change wording`, or `talk to
X before changing`. Leave keeps about things we cannot change. For the rest,
   offer the cheapest in-scope type, runtime check, test, or CI lint and wait
   for approval; unattended runs need the caller's approval up front. If
   approved, encode it, prove the check fails on a violation, then delete the
   comment. Otherwise delete it, report the constraint open, and sketch the
   out-of-scope work.
6. Report the deletion count, restored comments, reruns, the architect sketch,
   fixes, encoding offers, encodings, unenforced constraints, open work, and the
   reviewer's requested and resolved route.
