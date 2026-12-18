# Commands

Assumes: an event-sourced back end with WebSocket stream endpoints, and the shared `@lib`.

Group dependent writes in one synchronous generator so they commit or roll back together. The [runner](domain.md)
replays it whole on version conflict. Pass the runner to the [command operation](templates/command.md#command-operation)
in the handler's own module. Extract a shared transaction helper only for behavior several commands need.

Skeletons: [templates](templates/index.md). Registration: [conventions.md](conventions.md#registration). Auth guards: [auth.md](auth.md). New events: [domain.md](domain.md), then [templates](templates/index.md).

## Failures

Share one [failure union](../failures.md) across the domain’s endpoints. Include every refusal so callers can decode
`details` and switches stay exhaustive. Beside the union, one reply mapper chooses the status, calls the message function
and returns the failure as `details`.

```ts
type OrderFailure = Failure<"orderNotFound"> | Failure<"orderClosed">;

function orderFailureResponse(f: OrderFailure): Response {
  const content = { error: { message: orderFailureMessage(f), details: f } };
  switch (f.type) {
    case "orderNotFound":
      return json({ status: 404, content });
    case "orderClosed":
      return json({ status: 409, content });
    default:
      return f satisfies never;
  }
}
```

The handler lifts a domain `Result` with `Future.fromResult(result).mapRej(orderFailureResponse)`. A per-domain wrapper would only copy it. A failure that is not a refusal, such as a store fault, goes through the shared 500 mapper ([conventions](conventions.md#handlers)).

A write that several handlers share returns its own failure, never a reply. Each handler maps it once, because each replies differently: an error body, a redirect.

## Parse, decide, emit

1. Parse what needs no store into a `Result` and `.chain` into the write only on success, so invalid input never opens a transaction.
2. In the generator, load the stream by its id and pass it to one pure decision function, `(state, command): Result<Failure, Maybe<Event>>`. `Failure` refuses, `Nothing` changes nothing, `Just(event)` is the change. The rule stays out of the generator, and commands that share it cannot drift apart.
3. Emit only on `Just`, then return the `Result`. A refusal is a returned failure, never a throw, so it keeps its type up to the reply mapper. The one refusal that commits an event is a wrong one-time code ([auth](auth.md#secrets-and-one-time-codes)): the generator emits its miss or burn, then returns the failure.

This makes repeats safe: a resubmit decides `Nothing` and gets the first call's reply without a second event. A deterministic id, derived from the request or picked by the client, lets a retried create find the stream it made ([domain.md](domain.md#deterministic-ids)). Deleting what is already gone succeeds:

```ts
import { type Result, Success, Failure as Failed } from "@lib/result"; // renamed: `Failure` here is the @lib/error type

function deleteDecision(
  invoice: Maybe<Invoice>,
  command: DeleteInvoice,
): Result<InvoiceFailure, Maybe<InvoiceDeleted>> {
  if (invoice instanceof Nothing) return Success(Nothing()); // nothing there: the same success, no event
  switch (invoice.value.status) {
    case "draft":
      return Success(Just(new InvoiceDeleted({ invoiceId: command.invoiceId })));
    case "deleted":
      return Success(Nothing()); // already gone: the same success, no second event
    case "issued":
      return Failed(failure("invoiceIssued"));
    default:
      return invoice.value satisfies never;
  }
}
```

## Effects outside the store

Use the [transaction boundary](services.md#store-access-always-cleans-up) to decide where each write runs.
Pass independent services to the handler beside the runner. Keep remote calls outside the
[generator](domain.md#store-operations) because a replay can repeat them and rollback cannot undo them.
A service that can refuse resolves `Result<Failure<"case">, Proof>` so the handler can lift its reason directly.

For example, use separate steps only if consuming an invite remains valid when adding a member fails.
If membership and consumption must commit together, perform both in one transaction.

```ts
Future.fromResult(Email.parse(payload.email))
  .mapRej(inviteFailureResponse)
  .chain(email => invites.consume(email, payload.token).mapRej(serverError("invite consume")))
  .chain(consumed => Future.fromResult(consumed).mapRej(inviteFailureResponse))
  .chain(invite => addMember(invite).mapRej(serverError("member add")));
```

A handler reads the caller's stored credential through the secret store's service ([conventions.md](conventions.md#layers)), never from the payload, so a credential crosses the wire only when it is saved. A URL the client names for the server to call is checked first: https only, no private, loopback or link-local address, so a client cannot aim the server at its own network.

## Stream endpoints

A stream endpoint is a `StreamingEndpoint` (`@lib/endpoint`): one JSON request, then ordered JSON events over a WebSocket. Use it when the answer arrives over time or must end with a terminal event. Its `response` schema is an `s.discriminatedUnion` with the terminal variants `done` and `failed`. Handler signature: [conventions.md](conventions.md#handlers). A stream opens with two requests: the app posts to `streamTicket(path)` for a one-use ticket, then upgrades `path` to the socket and sends the request as the first frame. The runtime runs the auth guard on both. A stream endpoint is not a command: it gets no event-store runner and no session, and it is listed in the registry's stream section ([conventions.md](conventions.md#registration)).

- `emit` takes only progress events. The handler's `Future` resolves with `done` or rejects with a validated `failed` event, and the runtime sends that terminal event last. The app treats a socket that closes before a terminal event as failed ([client-usage.md](client-usage.md#failures)).
- `failed` carries the endpoint's failure union, mapped once from the source's error, so the client can switch on it and no raw error text crosses the edge.
- Wrap each throwing or promise-returning call where it enters (`Future.attemptP(...).mapRej(...)`) and map its error into `failed`, so the return type covers every exit and no error closes the connection without a terminal event.
- Read an async source through the runtime's drain helper, which closes it on success, failure and cancellation.
- Pass `signal` to the source, so a client that leaves stops it. On disconnect the runtime cancels the handler's `Future` and drops every later emit, so a handler never checks `signal` before emitting.

Skeleton: [templates](templates/stream.md#stream).

## A stream that waits for the client

When a stream needs the client to act, the handler registers a wait, then emits a request event, so even an instant reply finds it. The app posts the outcome to a separate endpoint, which settles the wait.

- Key the wait by the signed-in user, the server-issued run id and a server-generated call id, so a reply settles only its own call. A valid authenticated reply with no matching wait gets 404.
- Waits live in process memory, so route both requests to the same instance.
- A reply, the deadline, an abort or a cancellation removes the wait exactly once. Bind the wait to a signal that aborts when the client disconnects or the answer settles, so no wait outlives its stream.
- Cap pending waits per user across all streams, and have a bounded run stop issuing requests once its budget is spent.
- Keys hold ids only. Outcomes pass through and are never kept or logged.
