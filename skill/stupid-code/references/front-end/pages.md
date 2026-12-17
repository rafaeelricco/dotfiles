# Pages

Assumes: React windows whose state lives in zustand stores ([app router](index.md)), the UI kit imported as
`@ui/<module>`, and Phosphor icons.

For each independent [read lifecycle](../effects.md), fork one composed `Future` into one `RemoteData` cell.
Match it exhaustively in the owning view and pass resolved values to its children.

```tsx
import * as React from "react";
import * as s from "@lib/json/schema";

import { type Future } from "@lib/future";
import { type RemoteData, NotAsked, Loading, Failed, Ready } from "@lib/remote-data";
import { PackageIcon } from "@phosphor-icons/react/dist/csr/Package";
import { PageShell } from "@ui/page-shell";
import { LoadingRows } from "@ui/loading-rows";
import { Banner } from "@ui/controls";

type Order = s.Infer<typeof api.listOrders.response>["orders"][number];

const readOrders = (customerId: CustomerId): Future<FetchError<OrdersFailure>, Order[]> =>
  call(api.listOrders, { customerId }).map(reply => reply.orders);

function OrdersPage({ customerId }: { customerId: CustomerId }) {
  const [orders, setOrders] = React.useState<RemoteData<FetchError<OrdersFailure>, Order[]>>(NotAsked());

  React.useEffect(() => {
    setOrders(Loading());
    return readOrders(customerId).fork(
      error => setOrders(Failed(error)),
      list => setOrders(Ready(list)),
    );
  }, [customerId]);

  return (
    <PageShell title="Orders" Icon={PackageIcon}>
      {orders instanceof Ready ?
        <OrderTable orders={orders.value} />
      : orders instanceof Loading || orders instanceof NotAsked ?
        <LoadingRows />
      : orders instanceof Failed ?
        <Banner tone="warning" title="Orders didn't load" messages={[fetchErrorToString(orders.error)]} />
      : (orders satisfies never)}
    </PageShell>
  );
}
```

`api`, `call`, `FetchError` and `fetchErrorToString` are the app's endpoint catalog and request module
([client usage](../back-end/client-usage.md)).

## Where the read lives

Every cell starts at `NotAsked()`, including a status-only `RemoteData<E, void>` for a save in flight. Only the
effect or action that runs the work sets `Loading()`, so `Loading` always means that work is running.

### Page-local read

The default, as in the page above, when the read depends only on the page's props and stops when the page unmounts.
The cell lives in `useState`, and the one effect product code may write fills it. That effect is allowed only in this
shape ([app architecture](architecture.md#architecture)), so add nothing to it. Its cancel stops the read in flight on
unmount or on a new input, so a late reply never overwrites newer state.

### Controller read

Use the owning feature's store when a read must stop while hidden, starts on a user event or serves several
regions. A named action cancels the earlier read, sets `Loading()`, forks and keeps the cancel.
For visibility-driven reads the window runtime calls `activate()` and `deactivate()`. Deactivation cancels
pending work and clears its loading state. The view selects the cell with `useStore(store, state => state.orders)`.

```ts
type OrdersState = {
  orders: RemoteData<FetchError<OrdersFailure>, Order[]>;
  activate: () => void;
  deactivate: () => void;
};

function ordersStore(read: () => Future<FetchError<OrdersFailure>, Order[]>): StoreApi<OrdersState> {
  let cancel: Cancel = () => {};
  return createStore<OrdersState>(set => ({
    orders: NotAsked(),
    activate: () => {
      cancel();
      set({ orders: Loading() });
      cancel = read().fork(
        error => set({ orders: Failed(error) }),
        list => set({ orders: Ready(list) }),
      );
    },
    deactivate: () => {
      cancel();
      cancel = () => {};
      set(state => (state.orders instanceof Loading ? { orders: NotAsked() } : state));
    },
  }));
}
```

## Render

Match every `RemoteData` case with `instanceof` and end with `(cell satisfies never)`, so a new variant fails to
compile. `Ready` renders the content, `NotAsked` and `Loading` render `LoadingRows`, and `Failed` a `warning` `Banner`
showing `fetchErrorToString` of the error ([design system](design-system/components.md#empty-loading-error-toast),
[client usage](../back-end/client-usage.md#failures)).

The page matches its local cell or selects and matches the controller's cell. It renders inside `PageShell`,
which draws the title and icon, unless it is full-screen and draws its own frame. Pass each presentational
child the [resolved value](../types.md#transitions-and-narrowest-input) so it can render without rechecking
the state. A table is its own component ([tables](tables.md)). Writes follow [forms](forms.md).

## Compose the read

Build the read as one lazy `Future` from the lib's combinators ([lib](../lib/async.md#future)) and fork it once, in the
page's effect or the controller's action, so one cancel stops all of it. Never nest forks, fork in render, or drop the
cancel. A list whose items each need two independent reads:

```ts
type OrderDetails = { order: Order; customer: Customer; lines: OrderLine[] };

const readDetails = (order: Order): Future<FetchError<OrdersFailure>, OrderDetails> =>
  Future.concurrently({
    customer: readCustomer(order.customerId),
    lines: readLines(order.id),
  }).map(reads => ({
    order,
    ...reads,
  }));

const readOrderDetails = (customerId: CustomerId): Future<FetchError<OrdersFailure>, OrderDetails[]> =>
  readOrders(customerId).chain(orders => Future.mapConcurrently(readDetails, orders));
```

## Window state

A window composes its frame and regions. Keep feature state with its [owner](../ownership.md#frontend).
For local interactions shared by regions of one view (a query, a highlighted option and their handlers),
use a hook in that view's file that returns one
object of a declared type (`type OrderSearch = { … }`, not `ReturnType<…>`). Each region that shares it takes that
value as one prop, never as separate values and callbacks, and selects the store slices only it needs with its own
`useStore`. Inside the hook, name each branch of an event handler and route keys with a `switch`, so the handler
reads as a table. This holds for components private to one view. Shared components take plain props
([app architecture](architecture.md#code-locations)).
