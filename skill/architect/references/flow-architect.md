# Architect flow

Settle the shape of a change before code locks it in.

## Needs

The request and read access to the source it touches. The caller owns
authorization and implementation.

Skip this flow for an isolated fix that restores expected behavior without
changing a shared contract, a state transition, the source of truth, or
behavior across a process or runtime boundary. It goes straight to
implementation and verification.

## Steps

1. **Trace.** Read public types and operations first, then every caller and
   runtime path the change touches. List the systems involved. For an
   explicit readability review of existing code, also trace caller inputs to
   observable results and list the combinations the signature admits that
   callers cannot produce.
2. **Model.** Read the `stupid-code` skill's types, edge, and ownership
   references, plus its effects reference when state, async work, retries, or
   cleanup are involved. Apply its Model, Parse, Decide, and Run effects
   steps.
3. **Sketch.** Make two genuinely different shapes, each as typed signatures,
   type definitions, and module boundaries with the owner of each piece of
   state. Pick the one where each piece of state has one owner, each task has
   one supported way, and callers need to know least. For a large or contested
   design, run the `arena` skill instead of sketching alone. If workarounds
   keep repeating, redesign instead of patching. For a readability review,
   show the smallest design that makes outcomes and their selection rules
   clear, with before-and-after event sequences when outcomes depend on active
   work or transition order.
4. **Challenge.** Spawn one fresh read-only agent. Brief it with the original
   request, accepted constraints, the draft, source paths, and the
   [review guide](./review-guide.md). Without delegation, set the draft aside,
   review from the requirements and source in a separate pass, and disclose
   that you reviewed your own draft. Once a prototype exists, the `interrogate`
   skill can probe it; it drops findings no run proves, so skip it for a plan
   with no code behind it.
5. **Settle.** Check each finding against the source. Fold concrete decisions
   in and add scenarios with observable expected outcomes for the risks they
   address.

## Rules

- Stay read-only. The design is input to the caller's implementation, not a
  change of its own.
- Challenge before presenting the design or making the first affected edit,
  because a design shown or coded first anchors the review on it.
- Surface unresolved material questions before any affected edit.
- Revisit the design if implementation changes it materially.

## Output

The chosen shape with its typed signatures, the rejected shape in one line with
why it lost, the scenarios with expected outcomes, the challenger's findings,
and open questions beside the decisions they block. Carry the scenarios into
verification with the `verify` skill on the implemented result.
