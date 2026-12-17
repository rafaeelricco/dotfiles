# Server — router

Assumes: an event-sourced TypeScript server. An event store holds the truth, projections in a separate read store are
fed by event delivery, and the app compiles the server's client-safe endpoint contracts.

## Route

Read the smallest matching leaf, and [conventions](conventions.md) only for what its row names. Load the one
[template](templates/index.md) for a new shape. Shared types, failures, time values and file headers:
[stack](../stack.md).

| Task                                                                                                  | Read                                     |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Mental model, layers, names, handler signatures, registration, contract boundary                      | [conventions](conventions.md)            |
| Skeletons for a new contract, controller, stream, aggregate or event                                  | [templates](templates/index.md)          |
| New or changed command (a new stored field also touches its event and aggregate: [domain](domain.md)) | [commands](commands.md)                  |
| New or changed query, read-your-own-writes                                                            | [queries](queries.md)                    |
| Stream endpoint: one request, ordered events, a terminal `done` or `failed`                           | [commands](commands.md#stream-endpoints) |
| New event or aggregate, deterministic ids, store operations, conflicts, event schema changes          | [domain](domain.md)                      |
| New projection or reaction                                                                            | [consumers](consumers.md)                |
| Auth guard, privilege, session, one-time code, OIDC sign-in                                           | [auth](auth.md)                          |
| Startup, env vars, integrations, store cleanup, logs, the local stack                                 | [services](services.md)                  |
| Tests, the coverage gate, evals, what to run before a pull request                                    | [testing](testing.md)                    |
| Calling server endpoints from the app                                                                 | [client usage](client-usage.md)          |
| Agent tracing                                                                                         | [agent tracing](tracing.md)              |

## Intake

Ask only for details that change the output; otherwise follow the local pattern.

- Scope: new endpoint, event, aggregate, projection, reaction, auth guard, env var, review, or refactor.
- Area: an existing feature folder, or a new feature.
- New endpoint: command, query or stream; its guard; the events it emits; the projections it reads.
- New event: its aggregate, creation or transformation, a past-tense name.
- New projection: the events it consumes, its document shape, the queries that read it.
- New reaction: its trigger events, the state it decides on, its effect in the receipt's transaction, its stable name.

After the leaf (and its [template](templates/index.md) for a new shape), run the checks below.

## Traps the compiler misses

- Wiring it cannot see: event classes, consumer routes and their delivery destinations
  ([conventions](conventions.md#registration)).
- Work that can run twice: a store generator reruns on a conflict ([domain](domain.md#store-operations)), and event
  delivery redelivers ([consumers](consumers.md)).
- Stored history that must stay readable: shipped event schemas ([domain](domain.md#event-schema-changes)).

## Quality gates

- [ ] The [conventions review checklist](conventions.md#review-checklist) passes, and so does the touched leaf's review
      checklist where it has one ([auth](auth.md#review-checklist)).
- [ ] The quality check passes, and the integration suite when the change touches the event store, the read store or
      event delivery ([testing](testing.md#before-a-pull-request)).
- [ ] After a contract change, the app typechecks too ([client usage](client-usage.md#add-or-change-an-endpoint)).

## Scope

In: server source, server tests, the event-delivery config.

Out: the app's UI ([app router](../front-end/index.md)), the production deploy config, and CI unless asked.
