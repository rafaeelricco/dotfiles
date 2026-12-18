---
name: interrogate
description: >
  Adversaries try to break a change, plan, or design, and only findings proven
  by a run survive. Use for "interrogate", "adversarial review", "challenge
  this", "stress test this", "find blind spots", or before opening a PR.
requires: in-your-own-words
---

# Interrogate

Adversaries try to break a change or a design. A finding survives only when a
run proves it. Report the findings. Do not apply fixes.

## Frame

The scope is what the caller names. Otherwise it is the branch diff from its
merge base with the base branch, through the working tree. State the intent
with the `in-your-own-words` skill, from the user's messages, the commits, and
the PR description. Ask the user when the intent is unclear.

## Fan out

Spawn at least 3 fresh agents in one message, each in its own worktree with the scope's uncommitted changes copied in.
Give each the scope, the intent, and this brief:

> Break this change. Prove each finding with a run against the real code, such
> as a failing test, a repro script, or command output that shows the wrong
> behavior. For a design or plan, run a prototype or probe the current tree.
> Keep repros in your own worktree. Report each finding with a title, the exact
> command, the output it printed, and the output the intent requires. Leave out
> anything you did not run: style, naming, structure, and risks that need a
> future change to matter. No findings is a valid result.

## Verify

Rerun each finding's command yourself. Keep a finding when the output shows the
failure and the failure breaks the intent. Drop the rest. Merge findings that
share a root cause. Adversaries find different failures, so keep every verified
finding, not one adversary's list.

## Output

- **Intent**: the restatement.
- **Findings**: for each verified finding, the command, its output, how it
  breaks the intent, and which adversaries found it. Say "no verified findings"
  when none survive.
- **Dropped**: for each adversary, the count of dropped findings and why.
