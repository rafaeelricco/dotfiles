# Queries

Assumes: an event-sourced TypeScript server split into commands, queries and projections, with read models in a read
store and endpoint contracts from `@lib/endpoint`.

A query's local context names only the lookups it calls. Supply a reader's method or a committed read function
so a write cannot typecheck. Keep projection writers in the projection handler's context. Registration:
[conventions](conventions.md#registration). API schema and controller skeleton: [templates](templates/index.md). Guards:
[auth](auth.md).

## Handler contract

Base contract: [conventions](conventions.md#handlers).

- For example, `projection/text.ts` maintains the search index and exposes a candidate lookup.
  `query/searchOrders.ts` combines candidates with the caller's visible orders, resolves stale data
  and applies a pure ranking function. Keep that behavior in the [query](../ownership.md#backend).
- The reader of a per-user read model takes the owner's id in its signature, so a query cannot read a document
  without scoping the read to the caller, and another user's id reads as not found.
- A presence or status reply reads presence or status, not the stored value, so the value never enters the handler
  and a failure to load it cannot fail a yes/no question.
- A public query's guard proves nothing, so the handler narrows the actor (`Actor`, `@lib/actor`) itself, in a
  `switch` that ends in `satisfies never`.
- When who asks decides which parts a reply has, the reply is a union with one variant per case
  (`s.discriminatedUnion` of `s.variant`s), not a shared object with `Maybe` fields, so the client neither rebuilds the
  union nor renders a state that is never sent ([types](../types.md#impossible-combinations)).
- The response schema is the DTO. It declares only the fields the client may see, and the lib encoders write nothing
  else, so a stored document returned as-is loses its id and version. Write a mapper only when the wire shape differs
  from the stored one, such as a derived boolean or a rename.

## Failures

- Map a store or service fault without a fallback through the [shared 500 mapper](conventions.md#handlers).
- When absence is an answer the client shows, reply 200 with a `Maybe` field. When the record must exist, turn "not
  found" into the domain's error reply ([commands](commands.md)) with `.chain`, because `.mapRej` would merge it into
  the generic 500 with real store failures.
- When a read's type allows `Nothing` but an invariant guarantees a value (the signed-in caller's user), `Nothing` is a
  broken invariant: reply with the generic 500 through the shared mapper, which records it
  ([types](../types.md#when-the-type-is-not-yours)).
- A read whose upstream can fail for a reason the person can fix (a wrong key, a down endpoint) replies 200 with a
  `{ type: "failed", failure }` variant, so the UI shows it beside the input it concerns. A server fault stays a
  rejection.

## Read your own writes

A read model lags the event store, so a query that must show what the caller just wrote takes a per-item
`Consistency`: `any`, `atLeast { version }` or `latest`.

- The command replies with the aggregate version it committed. The client keeps the newest version it knows per item
  and sends it as the floor with every read.
- The query reads the read model once for the batch, then reads every item behind its floor (no document, an older
  version, or `latest`) from the event store in one read and takes the store's answer, because the read model is never
  ahead of it. Pair batch results with their ids, not by position, so no lookup asserts a value the type does not
  guarantee ([types](../types.md)). Nothing waits for a delivery, and an item asked at `any` costs one read-model
  lookup.
- A floor the store does not reach either (another account's version) gets what the store holds, and the client takes
  it.
- A client whose command reply is lost has no version to send. If it chose the id
  ([commands](commands.md#parse-decide-emit)), it finds its write by reading that id at `latest`.
- A record written once and never changed, committed before the caller's session starts (the user a sign-in creates),
  needs no version on the wire: the session is its floor. A missing document or a failed read-model read is answered
  from the event store, so a read-model fault cannot fail the caller's identity check. That read runs in a read-store
  transaction of its own, so a failed commit falls back too.
- One `Consistency` schema and one check over the version serve every read model:

```ts
const isBehind = (floor: Consistency, version: Maybe<number>): boolean => {
  switch (floor.type) {
    case "any":
      return false;
    case "atLeast":
      return version.maybe(true, v => v < floor.version);
    case "latest":
      return true;
    default:
      return floor satisfies never;
  }
};

isBehind(
  asked.consistency,
  doc.map(d => d.version),
);
```

## Hot queries

Reshape before caching: index the read path, or denormalize into the projection so the query is one key lookup. Ask
before adding a cache, since these conventions have no cache pattern yet.
