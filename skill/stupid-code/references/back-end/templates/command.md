# Template: command

Read [templates](index.md) first.

## Command contract

`command/<verbAndNoun>.api.ts` holds only the endpoint, its schemas and the types derived from them, so the client can compile it ([conventions](../conventions.md#contract-boundary)). The reply carries only what the caller uses next, such as the committed version. A refusal is the failure reply, so a `success` flag could only ever be `true`.

```ts
export { type Command, type CommandResponse, endpoint };

import * as s from "@lib/json/schema";

import { PlainEndpoint } from "@lib/endpoint";
import { Id } from "@lib/id";
import { DateOnly } from "@lib/time";

const endpoint = new PlainEndpoint({
  path: "/api/v1/orders/command/reschedule-delivery",
  method: "post",
  request: s.object({
    orderId: Id.schema<"Order">(),
    deliverOn: DateOnly.schema,
  }),
  response: s.object({}),
});

type Command = s.Infer<typeof endpoint.request>;
type CommandResponse = s.Infer<typeof endpoint.response>;
```

A query contract differs only in its path (`/query/<kebab-name>`), its type names (`Query`, `QueryResponse`) and a response that holds the fields the client shows.

## Command operation

In `command/rescheduleDelivery.ts`, the handler calls the operation directly. The generator implements
[parse, decide, emit](../commands.md#parse-decide-emit). Map a store fault through
[`serverError`](../conventions.md#handlers) and a refusal through
[`orderFailureResponse`](../commands.md#failures).

```ts
/*
Moves an order's delivery to another day. Resubmitting the same day emits no event.
*/

export { controller, rescheduleDelivery };

import { failure } from "@lib/error";
import { Future } from "@lib/future";
import { type Id } from "@lib/id";
import { type Maybe, Just, Nothing } from "@lib/maybe";
import { type Result, Success, Failure as Failed } from "@lib/result";
import { Auth, type ProofOf } from "@be/common/auth/policy";
import { type Command, type CommandResponse, endpoint } from "@be/domain/orders/command/rescheduleDelivery.api";

const authGuard = Auth.authenticated();
type Access = ProofOf<typeof authGuard>;
type Ctx = { runner: Pick<EventStoreRunner, "transact"> };
type Reschedule = Command & { readonly callerId: Id<"User"> };
type Decided = Result<OrderFailure, Maybe<DeliveryRescheduled>>;

const handler: CommandHandler<Command, CommandResponse, Access, Ctx> = ({ payload, auth, runner }) =>
  rescheduleDelivery({ runner }, { ...payload, callerId: auth.actor.userId })
    .mapRej(serverError("delivery reschedule"))
    .chain(decided => Future.fromResult(decided).mapRej(orderFailureResponse))
    .map((): CommandResponse => ({}));

const controller: CommandController<Command, CommandResponse, Access, Ctx> = {
  endpoint,
  authGuard,
  handler,
};

const rescheduleDelivery = ({ runner }: Ctx, command: Reschedule): Future<StoreFailure, Decided> =>
  runner.transact(function* (store) {
    const order = yield* store.find(Order, command.orderId);
    const decided = rescheduleDecision(order, command);
    const change = decided.withDefault(() => Nothing());
    if (change instanceof Just) yield* store.emit(change.value);
    return decided;
  });

const rescheduleDecision = (order: Maybe<Order>, command: Reschedule): Decided => {
  if (order instanceof Nothing || order.value.values.ownerId.compare(command.callerId) !== 0) {
    return Failed(failure("orderNotFound"));
  }
  return Success(rescheduling(order.value, command));
};

const rescheduling = (order: Order, command: Command): Maybe<DeliveryRescheduled> =>
  order.values.deliverOn.compare(command.deliverOn) === 0 ?
    Nothing() // a resubmit changes nothing
  : Just(new DeliveryRescheduled({ aggregateId: command.orderId, deliverOn: command.deliverOn }));
```
