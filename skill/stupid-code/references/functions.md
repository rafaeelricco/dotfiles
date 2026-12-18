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

An open string plus a default silently accepts new steps. A closed lookup makes missing cases fail to compile.

```ts
type StepId = "welcome" | "connect" | "invite";

const isDone: Record<StepId, (ui: UiState) => boolean> = {
  welcome: ui => ui.seenWelcome,
  connect: ui => ui.connected,
  invite: ui => ui.invited,
};
```

With `switch`, end with `default: return step.id satisfies never`.
