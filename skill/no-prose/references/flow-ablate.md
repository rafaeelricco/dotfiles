# No prose — ablate

Keep surviving prose only if a blinded eval shows it changes results.

## Blinding

- No `eval`, `test`, `judge`, `experiment`, `rubric`, `score`, `compare`,
  `benchmark`, or `candidate` in any directory, file, or prompt a candidate sees.
- The candidate prompt reads like an organic user request: the goal, not the meta.
- No chain-eliciting cues. Do not ask candidates which skills or files they
  applied. Grade from what they actually read and the shape of their output.
- Candidates do not know other candidates exist.
- The judge knows it is judging, but sees outputs by sanitized label only,
  never by model or condition. For pairwise judging, swap the order across two
  passes and count order flips as ties. Check whether winners are simply longer.

## Steps

1. **Pick tasks.** Choose 1 or 2 representative real tasks from the repository,
   each with an objective rubric and automated probe tests.
2. **Preregister the prune rule** before running any arm. For example: drop the
   larger text set unless its median beats the smaller one by at least 2 points
   with no probe regressions.
3. **Run 3 fresh isolated replicates per condition** on clean commits that
   differ only in the text under test, one fresh agent per run:
   - **A**: the full current instructions and skills.
   - **B**: domain-only instructions.
   - **C**: minimal root instructions, with no skills and no extra docs.
4. **Audit transcripts.** For every run, list the files the agent actually
   opened, as distinct from files merely present in its context. Flag any read
   across conditions: git history, sibling branches, or other runs.
5. **Grade blind.** Strip branch names, commit SHAs, and agent notes. Score
   with the probe tests first, then one fresh agent as judge for what the probes
   cannot decide.

## Report and prune

1. A scorecard across A, B, and C: medians, replicate spread, probe pass rates,
   and byte sizes before and after.
2. Every doc and skill that was never opened, every leak or blinding defect, and
   every case where extra text helped or hurt.
3. Delete every doc, rule, or skill that fails the preregistered rule. Never
   rationalize keeping prose that missed the bar.
4. Turn every failure that recurred across replicates into a test, type, or
   lint instead of adding prose.
