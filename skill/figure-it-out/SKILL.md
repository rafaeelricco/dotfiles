---
name: "figure-it-out"
description: "Design an auditable playbook when no narrower one fits: a large migration, an ambitious multi-part change, or work a human reviews after stepping away. Scales rigor to the task, runs a hypothesis loop, and logs decisions. Use for /figure-it-out or 'figure it out'."
disable-model-invocation: true
requires: architect
---

# Figure it out

When no narrower playbook fits, write one before coding. Track the five phases as tasks.

## Phase A: Frame

Inspect the starting state. Define an observable result that would prove success
and what would disprove it. Estimate the units of work, effort and blockers.
Default to stronger checks for irreversible or wide changes. Scale down for
low-risk, reversible work. Name the evidence each check must produce.

Present the scope and tradeoffs before a long run. Continue authorized,
reversible work and include one checkpoint for a multi-hour run.

## Phase B: Design the workflow

Write down the phases for review. Split the work into independently shippable
units and tackle the riskiest unknown first. Build the scaffolding and checks
before features. Capture a baseline so each result has a point of comparison.

- Run the `architect` skill for irreversible design choices. Skip settled,
  mechanical work and leave design comparisons to that skill.
- Parallelize only independent units. Give each writer a separate worktree or
  branch. Match reasoning effort to the difficulty of the assignment when the
  host supports it.

Add the units under Phase C. Record each result in Phase D as you go.

## Phase C: Run the loop

For each unit, state the hypothesis, make the smallest change and measure the
real artifact against the success criteria before starting the next unit.
Keep progress and revert only your unsuccessful change. Check the measurement
if a result looks too easy. A worker's report alone cannot establish success.

Pair delegated work with an independent judge. If a worker bypasses a check,
discard the result, tighten the brief and retry. Fix a faulty check separately.

Record VERIFIED, NOT VERIFIED or INCONCLUSIVE. Only VERIFIED passes.

## Phase D: Keep the audit trail

Log each unit's hypothesis, change, evidence, verdict and decision in a file
the reviewer can find. Include the log with the diff when a commit is authorized
and the log is suitable for the PR.

## Phase E: Verify and hand back

Check the complete product against the Phase A criteria. Turn recurring
corrections into automated checks.

Report the playbook, rigor and rationale, log path, verified results and open items.
