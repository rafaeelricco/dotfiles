# Architect flow

Settle the shape of a change before code locks it in. Stay read-only. The
caller owns authorization and implementation.

## When

Run before the first edit that changes a shared contract, a state transition,
the source of truth, or behavior across a process or runtime boundary, and
whenever asked to design. An isolated fix that restores expected behavior
without changing those decisions goes straight to implementation and
verification.

## Steps

1. **Trace.** Read public types and operations first, then every caller and
   runtime path the change touches. List the systems involved.
2. **Model with stupid-code.** Read the `stupid-code` skill's
   [types](../../stupid-code/references/types.md),
   [edge](../../stupid-code/references/edge.md), and
   [ownership](../../stupid-code/references/ownership.md), plus
   [effects](../../stupid-code/references/effects.md) when state, async work,
   retries, or cleanup are involved. Model real states and legal transitions,
   parse outside data once at the edge, keep decisions pure, and run effects in
   a named outer function.
3. **Sketch two shapes.** Make two genuinely different designs, each as typed
   signatures, type definitions, and module boundaries with the owner of each
   piece of state. Pick the one where each piece of state has one owner, each
   task has one supported way, callers need to know least, and there are the
   fewest moving parts and checks. If workarounds keep repeating, redesign
   instead of patching.
4. **Readability reviews.** For an explicit readability review of existing
   code, first trace caller inputs to observable results and find combinations
   the signature admits that callers cannot produce. Show the smallest design
   that makes outcomes and their selection rules clear. Include before-and-after
   event sequences when outcomes depend on active work or transition order.
5. **Challenge.** Before presenting the design or making the first affected
   edit, spawn one fresh read-only agent as a challenger. Brief it with the original request, accepted constraints, the
   draft, source paths, and the [review guide](./review-guide.md). Without
   delegation, set the draft aside and review from the requirements and source
   in a separate pass, and disclose that you reviewed your own draft. For a
   large or contested design, run the `arena` skill on the design instead of
   sketching alone, or the `interrogate` skill to probe the chosen sketch with
   prototypes.
6. **Settle.** Check each finding against the source. Fold concrete decisions
   in and add scenarios with observable expected outcomes for the risks they
   address. Surface unresolved material questions before any affected edit.

## Output

Present the design: the chosen shape
with its typed signatures, the rejected shape in one line with why it lost, the
scenarios with expected outcomes, the challenger's findings, and open
questions beside the decisions they block. Carry the scenarios into
verification, and use the `verify` skill on the implemented result when
available. Revisit the design if implementation changes it materially.
