# Edge

## Rules

- Requests, files, storage, users, other services, model output: parse once
  where they enter, into the precise type. Trust it after that.
- Inner code that re-checks means the edge parses too little, or its type is
  too loose.
- Never loosen the edge to simplify the inside. That is where checks belong.

## Raw input travels inward

Before: the domain function receives the raw query and checks it piece by piece.

```ts
app.get("/callback", (req, res) => finishSignIn(req.query));

function finishSignIn(query: Record<string, unknown>) {
  if (query.error === "access_denied") return cancelled();
  if (typeof query.code !== "string") return failed();
  // ...
}
```

After: the handler parses; the domain receives a union.

```ts
type Callback = { type: "denied" } | { type: "granted"; code: AuthCode; state: OAuthState };

app.get("/callback", (req, res) => {
  const parsed = parseCallback(req.query);
  if (!parsed.ok) return res.status(400).send(parsed.error);
  return finishSignIn(parsed.value);
});
```

## Edge stops too early

Before: the schema accepts any string, so the real parse happens deep inside.

```ts
const Task = z.object({ due: z.string().nullable() }); // "YYYY-MM-DD or null"

// three files later
const due = task.due === null ? null : (parseDate(task.due) ?? null);
```

After: the schema produces the domain type. Inside, `due` is already a date.

```ts
const Task = z.object({ due: isoDate.nullable() }); // isoDate parses to DateOnly
```

## Re-checking a decoded value

Before: the value was decoded, then widened back to `unknown` and checked again.

```ts
const event = decode(StreamEvent, raw);
if (event.type === "failed") throw errorOf(event);

function errorOf(e: unknown): Error {
  if (typeof e !== "object" || e === null || !("message" in e)) return new Error("bad event");
  // ...
}
```

After: the function takes the variant it handles.

```ts
const errorOf = (e: FailedEvent): StreamError => new StreamError(e.message);
```
