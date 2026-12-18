# App architecture

Assumes a React app using the shared UI kit and Zustand. Apply the [ownership rules](../ownership.md#frontend)
with the project's existing import boundaries.

## Architecture

Keep page-local state in the page. Use a store for a lifecycle that survives a view or serves several regions.
Check static and dynamic imports and test mocks against the project's architecture rules.

- Reads start in the owner of the active scope; a view reads a `RemoteData` snapshot.
- Writes are named actions or controllers. Pass a cancellation signal where the operation can stop, and expose a typed
  completion result.
- A cross-window event is declared once, with its name and payload schema, and is sent and received only through that
  declaration, never by a string name, so a wrong payload does not compile.
- Cross-store reactions live in the window's wiring module, which its composition root calls once. A store depends on
  another store only through a narrow read (`{ getState(): Pick<…> }`), so it cannot subscribe to it or set it.
- Product code has no `useEffect`, `useLayoutEffect` or `useInsertionEffect`, and no raw timer, frame or clock call,
  except the page-local read: one effect, keyed on the read's inputs, that sets `Loading()` and returns the `fork`
  cancel.
- Every other effect lives only at a registered owner that states its platform reason and has a test proving cleanup.
  Register one only for a lifecycle that React, the DOM or a library cannot express another way; never for a
  directory, a generic mount wrapper, or a delay that waits for something to settle.
- For a [control-local request](forms.md#submit), keep the `RemoteData` cell in `useState` and the `Cancel`
  in a `useRef`. Register one cleanup that cancels on unmount and test unmounting mid-request.
- Instead of an effect: derive values during render; call named store actions from event handlers; start
  subscriptions in the window's composition runtime (activate, deactivate, dispose) or in a store, with cleanup; read
  external snapshots with `useSyncExternalStore` or the store's hook.
- A callback ref that returns a cleanup works only on its own node: observe, measure or focus it, or set its source.
  Window or document listeners and native events belong to a controller.
- Time goes through the injected clock (the current instant, uptime, a wake-up after a `Duration` or at the next
  frame, and a tick source for a view that shows elapsed time). Only the system clock touches the platform.
  Tests drive time with a manual clock. For waits, follow [effects](../effects.md).

## Code locations

For a new layout, group by feature. This example shows a feature large enough to split. In an existing
page-based layout, apply the same responsibilities within its boundaries. Create only the files needed.

```text
features/orders/
  order-list.tsx        view and private components
  orders.store.ts       store factory, actions and effect execution
  orders.ts             pure logic shared by the list and store
  orders.adapter.ts     order-specific persistence or requests
windows/dashboard/
  dashboard.tsx         layout and navigation
  dashboard.runtime.ts  instance construction and disposal
  dashboard.wiring.ts   cross-feature subscriptions and cleanup
api/                    endpoint catalog and request transport
runtime/                shared clock, storage and host adapters
ui/                     reusable primitives
```

- A small feature can keep its transition and selectors in the store file. A hook used by one view stays there.
- Keep domain logic free of React, Zustand and adapter imports. Kit primitives never import features.
- Each kit component is documented in its leaf. Define reusable class variants with `cva()` beside the component,
  as in `buttonVariants` (`@ui/button`) for sizes and `badgeVariants` (`@ui/badge`) for named looks.
- Tests sit flat in `tests/`, named for what they cover. Shared fixtures and fakes live in `tests/support/`.
