---
name: "interrogate"
description: "Adversaries try to break a change, plan, or design, and only findings proven by a run survive. Use for \"interrogate\", \"adversarial review\", \"challenge this\", \"stress test this\", \"find blind spots\", or before opening a PR."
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

Give each adversary a separate worktree at the target revision with the
scoped local changes copied in. Keep the worktrees accessible to the parent
through verification. A worktree alone does not isolate untrusted code.
Apply the same trust and execution limits to workers and reruns.

Launch at least three fresh agents together when permitted and available.
If fewer can run, verify the available results and report the shortfall.
Give each the scope, the intent, and this brief:

> Break this change. Prove each finding with a run against the real code, such
> as a failing test, a repro script, or command output that shows the wrong
> behavior. For a design or plan, run a prototype or probe the current tree.
> Leave repros and inputs in your worktree for the parent. For each finding,
> give the title, absolute working directory, paths to any added files, exact
> command, exit status, observed output and expected result. Leave out
> anything you did not run: style, naming, structure, and risks that need a
> future change to matter. No findings is a valid result.

## Verify

Inspect each repro and confirm it exercises the scoped target. Rerun it
yourself from the reported directory. Keep only observed failures that break
the intent. If the inputs are missing or the command cannot run safely,
report a coverage gap. Merge findings that share a root cause across agents.

After reruns, capture the steps and inputs needed to repeat verified findings.
Include small repros inline or save them as artifacts before removing only
the temporary worktrees created for this review.

## Output

- **Intent**: the restatement.
- **Coverage**: completed adversaries and any gaps. Fewer than three completed
  reviews or a blocked rerun means incomplete coverage, even with no findings.
- **Findings**: for each verified finding, the working directory relative to
  the target root, repro steps or saved artifact, command, exit status, output,
  how it breaks the intent, and which adversaries found it. Say "no verified
  findings" when none survive.
- **Dropped**: for each adversary, the count of dropped findings and why.
