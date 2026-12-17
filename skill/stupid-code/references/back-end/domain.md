# Domain: aggregates, events and the event store

Assumes: an event-sourced TypeScript back end on a SQL event store, whose event-store runner drives each command's synchronous generator in one store transaction, and the shared `@lib`.

Folder layout and event names: [conventions.md](conventions.md). Skeletons: [templates](templates/index.md). Decision functions and refusals: [commands.md](commands.md).

## Aggregates

Commands decide which events to emit. Only events change aggregate state so replay can rebuild it. Read every field,
including id and version, directly from `values` without getters.

The class declares its tag as `static readonly type`, and its id is `Id<Tag>` for that literal tag ([lib](../lib/values.md#types)).

Decode each stored field to its domain type in the [event schema](../edge.md#edge-stops-too-early) so normalization
runs once. Derive a fixed set from one string-union schema shared by events and aggregate. Adding a value then reaches
every [exhaustive match](../functions.md#default-swallows-new-states).

```ts
const paymentMethod = s.stringEnum(["card", "invoice"]);
type PaymentMethod = s.Infer<typeof paymentMethod>;
```

## Events

A creation event builds an aggregate's first state. A transformation event spreads the prior values and overrides what changed.

- An event's values type is `s.Infer` of its schema, so the stored shape and the class cannot drift apart.
- An event states its tag once, on the class. Construction and registration derive the tag, aggregate, schema and event kind from the class, so no call site restates them.
- The store encodes and decodes events by tag, so an event class missing from the event schema registry ([conventions.md](conventions.md#registration)) throws on its first emit.
- Event code never writes the aggregate version, because the event store assigns it after every event, creation included.
- Applying an event always yields the next state, without throwing or skipping. The command has already narrowed the state and refused in its decision function, and replay runs the same code over stored history, so a refusal added later makes stored streams fail to load. The event carries what the next state needs, so applying it never branches on the prior state.

## Event schema changes

Replay decodes every stored event with its registered schema, and a stream holding an event it cannot decode fails to load as a corrupt event. Before the first release, change a schema in place and start from empty stores. After it, a shipped schema never changes: a new shape is a new event type.

## Deterministic ids

When an aggregate is unique per value (one invoice per order, one account per email), derive its id from that value with `Id.deterministicForAggregate(Aggregate, seed)` from `@lib/id`. It hashes `` `${type}:${seed}` ``, so the same seed always names the same stream, and no separate uniqueness index has to stay in sync.

It returns a `Result`, but it checks emptiness on the prefixed string, so it never fails and an empty seed still yields an id. Only the seed's parsed type rules out an empty or unnormalized seed, so each such aggregate has one id function that takes that type, and the `.unwrap(...)` lives only there:

```ts
static idFor(order: Id<"Order">): Id<"Invoice"> {
  return Id.deterministicForAggregate(Invoice, order.value).unwrap((message) => message)
}
```

Two racing creates for one seed compute the same id and both claim version 0. The runner reruns the loser, whose lookup now finds the winner's stream and skips the create. A command that writes several streams decides each emit from that stream's own lookup by its deterministic id, so a repeat call finds what exists and emits nothing.

## Store operations

A store generator reaches the store only by `yield*` on store operations, and it does no async work, not even an unawaited promise, because the runner resolves only store operations and may rerun the whole generator.

The store offers a load that throws when the aggregate is missing (absence is a bug), a load that returns `Maybe` (it may be absent), emit, and an event-id predicate, each named for what it returns ([names](../names.md)).

Within one transaction the store caches each aggregate it loads or emits, so a load after an emit sees the new state.

## Conflicts and retries

The store transaction runs at repeatable-read isolation. When it loses a race, by a serialization failure or by two emits clashing on the unique (aggregate id, version) key, the runner reruns the whole generator, up to a fixed number of attempts, without backoff, because these conflicts are cheap and unrelated to load. Any other failure propagates at once.
