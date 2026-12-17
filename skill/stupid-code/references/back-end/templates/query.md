# Template: query

Read [templates](index.md) first.

## Query controller

The reader takes the owner's id ([queries](../queries.md#handler-contract)). Failures follow [queries](../queries.md#failures).

```ts
type Ctx = {
  findOrder: (owner: Id<"User">, id: Id<"Order">) => Future<StoreFailure, Maybe<OrderView>>;
};

const handler: QueryHandler<Query, QueryResponse, Access, Ctx> = ({ payload, auth, findOrder }) =>
  findOrder(auth.actor.userId, payload.orderId)
    .mapRej(serverError("order read"))
    .chain(found =>
      found.maybe(Future.reject<Response, QueryResponse>(orderFailureResponse(failure("orderNotFound"))), order =>
        Future.resolve({ deliverOn: order.deliverOn }),
      ),
    );

const controller: QueryController<Query, QueryResponse, Access, Ctx> = {
  endpoint,
  authGuard,
  handler,
};
```
