# Backend conventions

Assumes: an event-sourced TypeScript server and a TypeScript client app in one repository, sharing `@lib`. Events are
the source of truth, projections live in a separate read store fed by event delivery, streams run over WebSocket, and
the client compiles the server's endpoint contracts. Lint enforces the layers, the feature layout and file names, and
the contract boundary, and bans `console` outside the logger.

## Mental model

- Commands use the aggregate transaction, which sees its uncommitted writes. Never read a projection here: delivery lags.
- [Projections](consumers.md) turn delivered, committed events into read views. Add one with its consuming query or reaction.
- Queries read projections or named read operations. For a caller’s own write, see [queries](queries.md).
- [Reactions](consumers.md) receive committed events and decide on current state before acting.

## Layers

Imports point one way: the composition root wires features, features build on the framework, and the server never
imports client code.

- `domain/<feature>/`: business code. Imports `common`, other features and `@lib`; never `app`, the endpoint registry
  or tests.
- `common/` groups infrastructure by concern (database, HTTP, external clients). Never imports `domain`,
  `app` or the endpoint registry.
- `app/` assembles the API and worker from shared infrastructure, endpoint registrations and cross-feature
  bindings. Keep feature operations in `domain/` as described in [ownership](../ownership.md#backend).

Private data that is not secret is an aggregate. A secret stays sealed in its own table behind the secrets module in
`common`, because events are permanent and reach every consumer. Changing a secret records a secret-free event in the
transaction that writes the row.

A feature holds only the folders below, each created when the feature has that responsibility, and no loose files. A
contract (`.api.ts`) lives only in `command/` or `query/`.

- `aggregate/` owns aggregate identity, state and replay via events. A class declares `static readonly type`.
  Keep shared concepts in separate files here. Every file without an aggregate class counts as client-safe.
- `event/<aggregate>/`: the events that build that aggregate.
- `projection/` holds one module per read model, including its repository, indexes, event handler and lookups.
- `command/`, `query/` and `reaction/` hold the operations and their private helpers.

## Names

| Concept       | File in `<feature>/`                                          | Name, URL or key                                                              |
| ------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Command       | `command/<verbAndNoun>.api.ts`, controller `<verbAndNoun>.ts` | URL `/api/v1/<area>/command/<kebab-name>`, key `<area>_command_<verbAndNoun>` |
| Query         | `query/<name>.api.ts`, controller `<name>.ts`                 | URL `/api/v1/<area>/query/<kebab-name>`, key `<area>_query_<name>`            |
| Stream        | `command/<verbAndNoun>.api.ts`                                | URL under `/api/v1/<area>/`, listed in the registry's stream section          |
| Aggregate     | `aggregate/<name>.ts`                                         | `static readonly type = "<PascalName>"`                                       |
| Event         | `event/<aggregate>/<verbedPastTense>.ts`                      | past-tense type (`OrderPlaced`)                                               |
| Projection    | `projection/<model>.ts`                                       | route `/api/v1/<area>/projection/<model>`, repository `Repo<Model>`           |
| Reaction      | `reaction/<name>.ts`                                          | route `/api/v1/<area>/reaction/<kebab-name>`, delivered as a reaction         |
| Failure union | `aggregate/<feature>Failure.ts`, or the concept file it fits  | the union and its schema ([commands](commands.md#failures))                   |
| Env var       | the environment module                                        | decoded once into `env.<NAME>` ([services](services.md))                      |

- Name a command for its effect and a query for its result or read operation, such as `orderDetails` or
  `searchOrders` ([names](../names.md)). Keep externally registered names stable during file moves.
- Write an endpoint's area, kind and name once and build both its `path` (the name in kebab case) and its registry
  key from them, because `@lib/endpoint` takes `path` as a plain string that drifts from a hand-typed key.
- `<area>` names a product area, which may span several features.
- A contract is a `PlainEndpoint` or `StreamingEndpoint` from `@lib/endpoint`, which accepts only `@lib/json/schema`
  schemas. A plain endpoint's method is always `"post"` ([client usage](client-usage.md)); a route that must be GET
  (a redirect callback, a health check) lives outside the registry.
- Aggregate and event types are globally unique; the event registry rejects a duplicate when it is built.
- Use camelCase for files.

## Handlers

An endpoint handler gets the decoded payload and the caller its auth guard proved. Anything else comes through a
context type argument: the domain declares it and the composition root supplies it, so a handler sees only the
services it names.

| Handler | Also gets                                  | Returns                                                             |
| ------- | ------------------------------------------ | ------------------------------------------------------------------- |
| Command | the session                                | a `Future` of the response, rejecting with an error reply           |
| Query   | nothing more, since a query writes nothing | a `Future` of the response, rejecting with an error reply           |
| Stream  | an abort signal and `emit`                 | a `Future` resolving with the `done` event, rejecting with `failed` |

**Server faults.** A store or service failure with no fallback goes through one shared mapper beside the generic 500
reply, which the request pipeline also uses. It takes a label naming the operation, then the cause, records both and
returns the 500, so no cause is dropped and the client never sees one: `.mapRej(serverError("invoice read"))`.

**Streams.** Terminal events, aborts and wrapping a throwing call: [commands](commands.md#stream-endpoints).

**Projections.** A projection handler gets the event, its store metadata and its write views; delivery, failure and
idempotency by version: [consumers](consumers.md).

**Reactions.** A reaction controller's factory takes the services it calls. Its decision and its effect follow the
receipt rules in [consumers](consumers.md).

**Store transaction.** What a store generator may do: [domain](domain.md#store-operations).

## Registration

Where each new piece is registered, and whether a check catches a missing one:

| Adding                        | Register in                                                                                | Caught if missing                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| Command or query              | the endpoint registry and the server's implementation map                                  | yes: the map is typed over the registry's keys    |
| Stream                        | the registry's stream section and the implementation map, with its start-frame size limit  | yes: the same map                                 |
| Event class                   | the event schema registry ([domain](domain.md#events))                                     | no: it fails at its first write                   |
| Projection                    | one entry in the composition root's projection record, its route, its delivery destination | the entry: yes; the route and the destination: no |
| Reaction                      | its route and its delivery destination, marked as a reaction                               | no                                                |
| Client-safe concept file      | the client's typecheck include list                                                        | yes: the client's typecheck                       |
| Env var                       | the environment module                                                                     | yes                                               |
| Table outside the event store | the startup schema step                                                                    | no                                                |
| Aggregate                     | nothing: the first event that references it is enough                                      | n/a                                               |

Derive a projection's read and write views from its one entry, so adding a projection is that entry plus the wiring
the compiler cannot see. A route with its own size limit declares it as an argument of its registration, as a stream
does, so mount order cannot drop it.

## Contract boundary

The client compiles every contract and client-safe file, so each one, and everything it imports, must be
client-safe. Such a file imports only `@lib`, other contracts, client-safe concept files and the client-safe `common`
modules the lint allowlist names. A schema a contract needs lives in a client-safe file, never beside the server-only
code it would drag in.

## Review checklist

Only what no compiler, lint rule or startup check catches:

- [ ] Every registration the table marks "no" is done.
- [ ] A domain error in the store generator is a returned `Failure(...)` from `@lib/result`, never a throw
      ([commands](commands.md)).
- [ ] A reaction effect outside the receipt's transaction takes an idempotency key ([consumers](consumers.md)).
- [ ] Authorization goes through an auth guard on privileges, never roles or a hand-rolled check ([auth](auth.md)).
- [ ] Only the environment decoder reads the raw environment ([services](services.md#environment)).
- [ ] Id, instant and duration fields reuse `Id.schema<Tag>()` ([lib](../lib/values.md#types)), `POSIX.schema` and
      `Duration.schema` ([time](../time.md)).
- [ ] A shipped event schema is unchanged; a new shape is a new event type ([domain](domain.md#event-schema-changes)).
