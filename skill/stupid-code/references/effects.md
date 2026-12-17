# Effects

## Rules

- One owner per piece of state. Others read it or ask the owner to change it; two writers drift apart.
- Derive, don't sync. A value computed from other state is computed where it is read, never stored and kept in step.
- Model one state machine per lifecycle. Combine facts that must change together, such as a route and the
  selection valid on it. Give independent operations their own progress and failure states, even in one store.
- The owner cancels superseded work and releases timers and subscriptions on disposal. If completion can still
  arrive, accept it only for the active run and scope. Reuse an existing request identity where possible.
- Work that can run twice (a retry, a redelivered message, a rerun after a conflict) is idempotent: key it by a stable
  id, or record it in the same transaction as its effect.
- Split failures into those a retry may fix (a timeout, a service that is down) and those it can't (a declined card,
  a malformed message). Retry only the first. Reject the second with its reason, so a message that can never succeed
  is not redelivered forever. Acknowledge a message only after its effect is recorded.
- Don't assume a downstream service ignores repeats. When its idempotency support is unknown, record the completed
  effect yourself, keyed by the message id, or ask the user what the service guarantees.
- Wait for a completion signal (a reply, an event, `transitionend`), not a delay. A timer that waits for things to
  settle hides a race; keep a deadline only as a recovery path.
- Build optional capabilities once at startup ([types](types.md#transitions-and-narrowest-input)).

## When a transition starts work

For a branching workflow, use `(state, event) → (next state, effects)`. The owner installs the state before
running effects so even an immediate reply reaches the right state. Feed each outcome back as a typed event.

| Current state | Event                   | Next state             | Effect                 |
| ------------- | ----------------------- | ---------------------- | ---------------------- |
| Idle          | Search A                | Loading A              | Request A              |
| Loading A     | Search B                | Loading B              | Cancel A and request B |
| Loading B     | Result or failure for A | Loading B              | None                   |
| Loading B     | Result for B            | Ready with B's rows    | None                   |
| Loading B     | Failure for B           | Failed with B's reason | None                   |

Here A and B identify runs, even if the search text is identical. Test the transition with these values and
the runner with a controllable request that settles after cancellation.

## Derive, don't sync

```ts
// two stores that must agree
const [items, setItems] = useState<Item[]>([]);
const [count, setCount] = useState(0);

// one fact, derived on read
const [items, setItems] = useState<Item[]>([]);
const count = items.length;
```

## Work that runs twice

A redelivered event would send the email again. Keyed by the event id, the second delivery does nothing.

```ts
const onSignedUp = (event: SignedUp, outbox: Outbox, mailer: Mailer) =>
  outbox.once(event.id, () => mailer.send(event.email, welcome));
```
