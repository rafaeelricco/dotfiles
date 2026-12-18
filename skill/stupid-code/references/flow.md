# Stupid code

## Scope

Use the project's language, types and tools. In plan or review mode, keep all work read-only and return a
concrete plan or prioritized findings with risks. Preserve the requested scope throughout.

## Run swarms

As the lead, launch subagents in parallel by default whenever tasks or review questions are independent.
This includes plans and reviews. A single file can have independent questions about its transitions and its
callers. Work locally for an indivisible task or when the user asks you to work alone.

- Give each agent a distinct question or file set, the behavior to preserve, the requested mode and this skill.
  Agents apply the coding rules without spawning more agents.
- For implementation, give each file one writer. Keep shared contracts and integration with the lead.
  If edits overlap, parallelize read-only investigation or review instead.
- Work on the remaining scope, then collect the results, resolve disagreements against the code and verify the
  combined result. For changes across boundaries, have a different agent check the integration. State what
  ran in parallel. If delegation is unavailable or disallowed, cover the same questions locally and say so.

## Steps

1. **Model** real states, legal transitions and the narrowest inputs so the types enforce the domain. Read [types](types.md).
2. **Parse** outside data once into the precise type at the [edge](edge.md).
3. **Decide** with pure functions. Pass in all facts, including the current time or a generated id. Return a
   value, a new state or a typed description of work without mutating inputs or reading ambient state.
4. **Run effects explicitly.** A named outer function reads inputs, calls the decision and performs the work.
   Pass it the clock, randomness, storage or service functions it uses. A straight-line call needs no effect
   framework.
5. **Name** each value or effect for what it represents. Read [names](names.md).
6. **Write** flat [functions](functions.md) that cover every state.
7. **Review** with the list below. If a type admits an impossible state, fix the type and remove the check.
   If the type is outside scope, keep the guard and name the invariant.

## Route

- A function that can fail, a thrown or caught value → [errors](errors.md)
- State, async work, retries or cleanup → [effects](effects.md)
- Features, stores, server operations, dependencies or file layout in any stack → [ownership](ownership.md)
- TypeScript → [typescript](typescript.md)
- Code using the shared `@lib` or `@ui` → add only the matching [stack conventions](stack.md).

## Review

1. Does any check or fallback guard a state the type could rule out?
2. Is outside data parsed exactly once, where it enters?
3. Does every match handle every case, with no `default` that swallows a new one?
4. Does each name say what the value is, or which effect the function has?
5. Does the top function read as a list of steps?
6. Can a test check the decision with plain values, without starting a UI, clock, network or database?
7. For edits, run the relevant type checks and tests. Exercise the effect boundary separately, including
   failure and cancellation where applicable. Report any unverified behavior.

## Rules

- When a step does not fit, explain why and continue.
- Build only what the task needs. Extra parameters, layers and fallback paths cost review and maintenance.
- Among workable designs, choose the fewest moving parts and checks.
- A comment says what a module is for, or why the code is shaped this way. Never narrate what the next lines do: that
  drifts with the code.
