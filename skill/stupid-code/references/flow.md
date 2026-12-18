# Stupid code

## Scope

Use the project's language, types and tools. Stay within scope. Keep plans and reviews read-only.
Return a concrete plan or prioritized findings with risks.

## Parallel work

Keep indivisible or small, cohesive tasks local. Otherwise parallelize independent work by default, including plans,
reviews and distinct questions about one file. When asked to work alone or delegation is unavailable
or disallowed, cover the same questions locally and say so.

- Give each worker this skill, the mode, behavior to preserve and a distinct question or file set.
  Workers never delegate. Assign one writer per file. Where edits overlap, parallelize investigation or review.
- The lead owns shared contracts and integration. Complete remaining work, collect results, resolve
  disagreements against the code and verify the combined result. Have another agent check cross-boundary
  integration. Report what ran in parallel.

## Steps

1. **Understand** observable behavior. Preserve it unless asked to change it. Reproduce bugs first when
   feasible. Protect uncertain behavior with focused tests before refactoring.
2. **Model** legal transitions and narrow inputs to make illegal states unrepresentable.
   Remove guards the types rule out. For out-of-scope types, keep the guard and name the invariant.
3. **Parse** external data once at entry into precise types.
4. **Decide** in a pure functional core. Pass facts including time and generated IDs.
   Return values, new states or typed work without mutating inputs or reading ambient state.
5. **Run effects** in a named imperative shell. Pass in the clock, randomness, storage or services it uses.
   Read inputs, call the decision and perform the work. Direct calls need no framework.
6. **Simplify** for local understanding. Prefer deletion and derived values. Give each responsibility one owner. Keep related logic together.
   Add abstractions only when they reduce complexity. Comment on purpose or rationale because narration drifts.
7. **Verify** edits with relevant type checks and tests. Test decisions with plain values and effects separately,
   including failure and cancellation where applicable. Report unverified behavior. Stop when the task is complete.

Explain skipped steps when they don't fit and continue.

## Routes

- Domain states, transitions, narrow inputs → [types](types.md)
- External data → [edge](edge.md)
- Naming values and effects → [names](names.md)
- Function structure and exhaustive matches → [functions](functions.md)
- Any possible failure (return expected failures as typed values), throw or catch → [errors](errors.md)
- State, async work, retries or cleanup → [effects](effects.md)
- Features, stores, server operations, dependencies or layout in any stack → [ownership](ownership.md)
- TypeScript → [typescript](typescript.md)
- Shared `@lib` or `@ui` → [stack conventions](stack.md)

## Review

Check each applicable step. Do names reveal values and effects? Does the top function read as flat steps?
Does every match cover all cases without a default hiding new ones? Can decisions be tested without a UI,
clock, network or database? What checks, parameters or layers can go?
