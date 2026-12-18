# Template: stream

Read [templates](index.md) first.

## Stream

The contract has the same file shape, built with `StreamingEndpoint`. Its `response` is the event union, which ends with `done` or `failed` ([commands](../commands.md#stream-endpoints)).

```ts
const endpoint = new StreamingEndpoint({
  path: "/api/v1/orders/summarize",
  request: s.object({ orderId: Id.schema<"Order">() }),
  response: s.discriminatedUnion([
    s.variant({ type: "text", text: s.string }),
    s.variant({ type: "done" }),
    s.variant({ type: "failed", failure: summaryFailureSchema }),
  ]),
});

type Command = s.Infer<typeof endpoint.request>;
type Event = s.Infer<typeof endpoint.response>;
```

```ts
const handler: StreamHandler<Command, Event, Access> = ({ payload, auth, signal, emit }) =>
  drain(
    () => summarize(auth.actor.userId, payload.orderId, signal),
    text => emit({ type: "text", text }),
  )
    .mapRej(summaryFailureOf) // the source's Error → one SummaryFailure case
    .bimap(
      failure => ({ type: "failed", failure }),
      () => ({ type: "done" }),
    );

const controller: StreamController<Command, Event, Access> = {
  endpoint,
  authGuard,
  handler,
};
```
