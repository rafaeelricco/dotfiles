# Functions

## Rules

- The top function reads as a list of steps; the steps live below it.
- Early returns, not nesting. A deep block wants its own name.
- Inputs in the signature, not captured from an outer scope.
- Handle every state explicitly, so a new state can't slip through.
- A variable reassigned across branches → a function that returns it.
- Split for the reader, not a quota. A piece with no good name stays inline;
  a few repeated lines beat a forced abstraction.

## The top function reads as steps

```ts
async function importContacts(file: File): Promise<Report> {
  const rows = parseCsv(await file.text());
  const contacts = rows.map(contactOf);
  await saveAll(contacts);
  return reportOf(contacts);
}
```

## Default swallows new states

Before: `id` is any string, and `default` hides typos and new steps.

```ts
type Step = { id: string; title: string };

function isDone(step: Step, ui: UiState): boolean {
  switch (step.id) {
    case "welcome":
      return ui.seenWelcome;
    case "connect":
      return ui.connected;
    default:
      return false; // a new step is silently never done
  }
}
```

After: a closed set of ids. A missing case fails to compile.

```ts
type StepId = "welcome" | "connect" | "invite";

const isDone: Record<StepId, (ui: UiState) => boolean> = {
  welcome: ui => ui.seenWelcome,
  connect: ui => ui.connected,
  invite: ui => ui.invited,
};
```

With `switch`, end with `default: return step satisfies never`.

## Nesting, reassignment, options nobody asked for

Before:

```ts
function getShippingCost(order, opts = { express: false, fallback: 5 }) {
  let cost;
  if (order) {
    if (order.country === "US") cost = 5;
    else if (opts.express) cost = 30;
    else cost = 15;
  }
  return cost ?? opts.fallback;
}
```

After: the cases become a type, and the function becomes a lookup.

```ts
type Shipping = "domestic" | "international" | "express";

const shippingCost: Record<Shipping, Money> = {
  domestic: 5,
  international: 15,
  express: 30,
};
```
