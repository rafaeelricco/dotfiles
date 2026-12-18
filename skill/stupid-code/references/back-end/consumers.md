# Consumers: projections and reactions

Assumes: an event-sourced TypeScript server with a SQL event store, a job queue in the same database, a separate
document read store, and an event delivery service that POSTs each committed event to consumer routes at least once,
partitioned by correlation id, and reads acknowledge or retry from the reply body.

Projections write read models. Reactions run side effects. Define new events first ([domain](domain.md)).

## Delivery

- Delivery routes run only on an internal listener that no deployment publishes, so outside traffic never reaches
  them. Each route checks the delivery service's HTTP Basic credentials and parses its own body with a limit sized
  for events, so the public request limit can't reject a large event ([conventions](conventions.md#registration)).
- A consumer carries its identity. A projection is `{ path, decoder, project }` and a reaction is
  `{ name, path, decoder, decide, act }`. Registration takes the consumer alone, so a name or path can't be paired
  with the wrong consumer. The decoder accepts only the event classes the consumer handles.
- Each consumer fails with its own failure union `F`, such as a store failure or
  `Failure<"behind", { version: number }>` (`@lib/error`). A projection's `project` returns `Future<F, void>`. Every
  failure means roll back and retry, so only the route builds the reply (step 3).
- A consumer reads the delivered event's own aggregate with the event-store read that fails when it is absent. An
  absent or behind stream, or a failed store operation, rejects the delivery, because both can recover while the
  delivery is held. A corrupt event also rejects and may need repair. Acknowledge and log only state the
  delivered event does not vouch for: a superseded request, or an absent related stream.

One route builder per consumer kind (`projectionRoute`, `reactionRoute`) runs these steps:

1. Decode the event and its envelope (event id, aggregate version, correlation id). An event the consumer doesn't
   accept decodes to `Nothing` and is acknowledged before any transaction opens.
2. Run the consumer in one transaction: the read store's for a projection, the event store's for a reaction.
3. Reply with status 200 either way. A resolution acknowledges. A rejection is described once with `describe`
   (`@lib/error`) and asks for a retry.

## Per-aggregate read models: rebuild from the stream

A projection is idempotent by version. Its document stores the stream version it reflects, and the projection skips
any delivery that version covers, so it needs no receipt.

A retry holds the destination's partition (one correlation id, which an aggregate's later events inherit) at the
current delivery. Earlier events never arrive again, so only the stream can rebuild a document lost after its creation
was acknowledged. The read store reads an undecodable document as absent and logs it, so a projection sees `Maybe<Doc>`
and rebuilds it like any absent one. For a document that mirrors one aggregate:

- Accept every event class of the aggregate, so each change reaches the view.
- Absent or older: read the aggregate. Once its version reaches the delivery, upsert the view of its newest state,
  with only the fields its readers use.

A view built from several streams compares the delivery with its own source stream, and decides what an absent
related stream means: an order's view can be written before any shipment exists.

Test both recovery cases: an event delivered after its document is lost rebuilds it, and an event whose stream is
absent gets a retry and writes no document.

## Reactions

Use a reaction when the effect belongs to a business fact that already happened, not to the request that caused it:
queue a job, request an email, or emit a follow-up event.

### Receipts: one transaction with the effect

The reaction route runs each delivery in one repeatable-read transaction on the event store:

1. Claim the receipt `(reaction name, event id)` with an insert that does nothing on conflict. If it is already
   claimed, nothing else runs.
2. `decide` reads (and may emit) through the event store and returns `Maybe<D>`.
3. On `Just`, `act` performs the effect on the same transaction, such as a queue send or a row write.

Receipt and effect commit together, so a duplicate delivery, a redelivery after a crash between commit and
acknowledgement, or one after the queue deleted the job finds the receipt and runs nothing. A concurrent duplicate's
claim fails with a serialization error, and the store's retry finds the receipt. Receipts are never pruned and live
in the event store's database, so a read-store rebuild can't re-arm them.

The receipt key is the reaction's stable name, not its route. Never rename it, or every past event looks new.

### Decide on current state

- Decide on current state, not on the event alone, because a later event may have superseded what a delayed delivery
  describes. A superseded request earns a receipt and does nothing.
- Key queued work by the id the event carries for it (a run or request id), and fence the worker by that id, so an
  older job can't finish a newer run.

### External effects

For a remote effect such as mail, enqueue the work in the receipt's transaction. Call the provider
from the worker, outside the retryable transaction. A crash after the provider accepts the request
but before the worker records success can repeat the call. The receipt deduplicates enqueueing only.

Reuse a provider-supported idempotency key for the same effect across retries, scoped by reaction,
event and effect. Check the provider's retention window. Without that guarantee, report the duplicate
risk and reconcile uncertain outcomes before retrying when duplicates are unacceptable.

## Add a consumer

1. Pass the factory what the consumer uses. A projection gets a read-only event store and write access only to the
   read models it owns, so a delivery can change nothing else. A reaction gets the services it calls
   ([services](services.md)) and the injected clock.
2. Register the consumer, and add a destination for its route path to the delivery service's config. Mark a reaction
   destination as never replayable; receipts are the second guard if an offset is ever reset.
3. Register a projection's read model with the read store, and expose its reader only to the queries or services that
   read it. Add a query if clients read it ([queries](queries.md)).
