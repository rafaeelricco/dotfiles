# Template: aggregate and events

Read [templates](index.md) first.

## Aggregate

Every field is `readonly`. Only an event produces a new state, and a writable field would let code change the aggregate without one ([domain](../domain.md#aggregates)).

```ts
class Order implements Aggregate<"Order"> {
  static readonly type = "Order";

  readonly values: {
    readonly aggregateId: Id<"Order">;
    readonly aggregateVersion: number;
    readonly ownerId: Id<"User">;
    readonly deliverOn: DateOnly;
    readonly placedOn: POSIX;
  };
  constructor(values: Order["values"]) {
    this.values = values;
  }
}
```

## Events

On placement, take the owner from the authenticated actor. Persist it in the creation event so replay restores ownership.

```ts
const placed = s.object({
  aggregateId: Id.schema<"Order">(),
  ownerId: Id.schema<"User">(),
  deliverOn: DateOnly.schema,
});

class OrderPlaced extends CreationEvent<Order> {
  static readonly aggregate = Order;
  static readonly type = "OrderPlaced";
  static readonly schema = placed;

  readonly values: s.Infer<typeof placed>;
  constructor(values: s.Infer<typeof placed>) {
    super();
    this.values = values;
  }

  // no version: domain.md#events
  createAggregate(recorded: Recorded): Omit<Order["values"], "aggregateVersion"> {
    return {
      aggregateId: this.values.aggregateId,
      ownerId: this.values.ownerId,
      deliverOn: this.values.deliverOn,
      placedOn: recorded.on,
    };
  }
}
```

A transformation event has the same shape. It extends the transformation base and replaces `createAggregate` with:

```ts
transformAggregate(order: Order): Order {
  return new Order({ ...order.values, deliverOn: this.values.deliverOn })
}
```
