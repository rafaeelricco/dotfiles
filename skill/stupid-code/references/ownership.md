# Code ownership

Trace one user action from entry to result. Find who makes the decision, who owns each lifetime and who
performs each effect. Use those boundaries to choose what to move or merge.

## Modules

- Keep private types, decisions and helpers with their caller. Extract a module for a distinct responsibility,
  a dependency boundary or a second consumer of the same rule. A large cohesive file is fine.
- Put a concept's schema, limits and conversions with the feature that defines it. Import the named owner
  directly. Avoid `index` files and re-export barrels unless a framework entry or public package requires one.
- Declare the smallest typed operations the consumer needs beside it. The composition root constructs real
  dependencies and connects features. Break a cycle by supplying the needed operation there. Keep shared
  infrastructure independent of product features.

## Frontend

- Group a feature's views, state, events, pure transitions, selectors and effects together. Start with a named
  view and its local logic. Use the existing page as the owner when it already scopes that feature.
- Keep state at the narrowest lifetime that covers its readers. Apply the [lifecycle rules](effects.md)
  before adding a store. Views select values and dispatch actions. Reusable UI takes plain props.
- Pure decisions depend only on values. Stores receive typed functions for platform and network effects.
  A screen or window creates its instances, wires cross-feature reactions once and disposes them. Features
  never import their host.

## Backend

- Each operation owns its input, decision, implementation and result. Call it directly from its handler or
  worker. Avoid a feature-wide service or registry that repeats every signature just to forward calls.
  Test the same operation with controlled dependencies.
- Give reads only read capabilities. A query owns selection, ranking and fallback. The read model owns
  storage, indexes, maintenance and reusable lookups. Keep a write's atomic changes in one transaction.
  Share transaction behavior when several operations need it.
- Keep application-wide registration and wiring at the root. Adding an operation with existing dependencies
  should touch its contract, implementation, registration and tests without another list of feature methods.

## Reorganizing code

For a proposal, show the target tree and identify what moves, merges or disappears and why. For an approved
move, update all consumers together, including tests, aliases, architecture checks and documentation.
Preserve external contracts and persisted formats unless the task changes them. Check for stale imports,
path collisions and new dependency cycles. Use the project's architecture checks when present.
