# Edge

Failures found while parsing: [errors](errors.md).

## Rules

- Requests, files, storage, users, other services, model output: parse once
  where they enter, into the precise type. Trust it after that.
- Inner code that re-checks means the edge parses too little, or its type is
  too loose.
- Never loosen the edge to simplify the inside. That is where checks belong.

## Raw input travels inward

Parse the raw query in the handler so the domain receives only these cases.

```ts
type Callback = { type: "denied" } | { type: "granted"; code: AuthCode; state: OAuthState };

app.get("/callback", (req, res) => parseCallback(req.query).either(error => res.status(400).send(error), finishSignIn));
```

## Edge stops too early

Decode the date itself so inner code never parses a nullable string.

```ts
const Task = s.object({ due: s.nullable(DateOnly.schema) }); // parses "YYYY-MM-DD"
```

## Re-checking a decoded value

Keep the decoded variant narrow so downstream code can trust its fields.

```ts
const failureOf = (e: FailedEvent): StreamFailure => ({
  type: "failed",
  message: e.message,
});
```
