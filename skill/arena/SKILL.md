---
name: arena
description: >
  Spawn N parallel candidates at the same task, pick a base, and graft the
  strongest parts of the others into it. Use for /arena, "arena this", or when
  one attempt at a non-trivial artifact or design would lock in the wrong shape.
---

# Arena

Keep a task list with one entry per phase (Frame, Fan out, Judge, Pick, Graft,
Verify) before launching anything.

## Frame

Every candidate gets the same prompt, so the prompt is the contract.

1. State the artifact each candidate produces.
2. Write the rubric: 3 to 6 concrete, gradeable criteria for success on this
   task. The picker uses it in Pick. Candidates see only the task.
3. Choose at least three candidates. Allow more for distinct design directions
   and vary their models when the host supports it.
4. Assign each candidate its own output location: a git worktree where possible,
   otherwise a temp directory.

## Fan out

Spawn all candidates in one message. Give each fresh agent the task, paths to
the shared inputs, its own output path and instructions to produce the artifact
plus a short rationale naming the alternatives it considered and rejected.
If a candidate produces no output, continue with N-1 and note the dropout.

## Judge

After all candidates finish, spawn one fresh read-only agent as judge. It sees
candidates by path label only, never by model, scores each on each rubric
criterion, and recommends a base. It runs while you read.

## Pick a base

Read every candidate end to end. Score each against the rubric criterion by
criterion, not on overall feel, and compare with the judge. Agreement confirms
the pick. Disagreement means one of you is biased or the rubric was ambiguous:
read both rationales before deciding.

Pick the base a future maintainer can extend most easily without breaking
invariants. When two feel tied, prefer the cleaner boundary or smaller API.

## Graft

Walk each other candidate once more for what is worth porting, usually one or
two things each. Fold each graft in by hand, redesigning so the result keeps
one mental model. Do not paste mechanically.

If the candidates converge on one shape, that is strong agreement: note it and
ship the shared shape. If they diverge wildly, the frame was under-specified:
reframe and run again rather than averaging.

## Verify

Verify the result like any other output, against the real artifact. If
verification finds a problem the arena missed, either the frame was wrong
(reframe and run again) or a candidate caught it and you missed the graft (go
back to Graft).

## Output

One artifact, with a short note naming the base and why, the judge's verdict,
each graft with its source candidate, what was rejected and why, any
convergence or dropouts, and the verification result.
