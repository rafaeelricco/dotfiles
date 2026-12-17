# Client usage: calling server endpoints from the app

Assumes: a TypeScript app and its TypeScript server in one repository, sharing `@lib`.

## Catalog and contracts

- Compile [client-safe server files](conventions.md#contract-boundary) through one path alias, without codegen or a
  client SDK, so contract changes typecheck against callers.
- Import endpoints from the app’s flat `api` catalog, one import per called contract, keyed by endpoint name for search.
  Elsewhere import only client-safe server files. The server registry would bundle server-only modules.
- Preserve contract paths, field names and discriminants even in fixtures. Choose display labels separately.
- Infer request and response types with `s.Infer<typeof api.<name>.request>` or `.response` from `@lib/json/schema`.
  Pass payloads directly so the compiler sees mismatches.

## Requests: `call` and `stream`

The app's request module wraps `fetch`. `call` accepts only a `PlainEndpoint` and `stream` only a
`StreamingEndpoint`, so the compiler rejects the wrong kind. Both come from `@lib/endpoint`, so the request module
imports nothing from the server.

`call` returns a lazy `Future` ([lib](../lib/async.md#future)), so forking it twice sends the request twice. Never `await`
it or wrap it in a `Promise` or `Future.attemptP`, because either loses the cancel and the typed failure. Cancelling a
fork stops every later callback.

An adapter keeps the failure in the Future's error type and never collapses it into a boolean or a fallback value,
so the caller can show which failure happened. It chains effects with `.chain`, because inside `.map` the effect and
its failure are hidden:

```ts
const saveOrder = (order: OrderDraft): Future<FetchError<OrderRefusal>, void> =>
  call(api.saveOrder, order).chain(() => reloadOrders());
```

`stream(api.<name>, body)` returns a lazy `Stream` from `@lib/stream`. The response schema validates each frame. The
stream yields progress events and completes on `done`.

- With an abort signal of your own, use `for await` over `.iterate(signal)`. The first `next()` starts the request.
  Aborting the signal or leaving the loop closes it.
- To compose with a `Future`, use `.forEach` with a synchronous callback.
- A stream whose run takes follow-up requests opens with `{ type: "started", revision, runId }`: the session revision
  it runs under and the server's id for the run, which the follow-ups quote. Callers read it like any other event,
  because a side callback would force reassigned variables and absence checks.

## Failures

An endpoint that can refuse declares its failure union and schema in a client-safe file ([commands](commands.md#failures)).
Its contract file names that schema; the endpoint descriptor has no failure field. The request module decodes a
refusal's body with it once, at the edge, into a closed union, so an adapter never guards an `unknown` error from
`call` ([edge](../edge.md)).

`call` rejects with `FetchError<F>`, where `F` is the endpoint's failure:

- `NetworkError`: the request failed, was redirected or timed out.
- `BadStatus<F>`: a non-2xx reply. It carries the status, the server's message (or the status text) and the body
  decoded as `F`.
- `UnableToDecode`: the reply didn't match the response schema.

A stream's `failed` event carries `F` through the response schema. The request module throws only these cases from
a stream, but `@lib/stream` types the rejection as `unknown`, so the adapter narrows it once:

```ts
type StreamFailure<F> =
  | FetchError<F> // the request, or a frame that didn't decode
  | Failure<"failed", { failure: F }> // the server's `failed` event
  | Failure<"streamEndedEarly"> // closed before `done` or `failed`
  | Failure<"aborted">; // the caller's own abort
```

`Failure` is from `@lib/error`. The adapter that owns the operation maps these failures exhaustively, without
checking the signal first. A call site shows a `FetchError` through the request module's `fetchErrorToString`, or
it maps a 401 to a sign-in prompt. The request module already reports each 401 to the session
([session](../front-end/session.md#account-changes)), so a call site never reports it again.

## UI state

A call site keeps the pending request in a `RemoteData<FetchError<F>, T>` ([lib](../lib/async.md#remotedata)). Reads:
[pages](../front-end/pages.md). Writes from a form or a single control: [forms](../front-end/forms.md#submit).

## Session token

- Only the request module holds the session token. It keeps the token in OS secure storage and one memory cell,
  never in web storage, because any script in the webview can read web storage. App code handles account identity
  and never reads or stores the token.
- Requests send `Authorization: Bearer <token>` with `credentials: "omit"`, so cookies play no part.
- The cell's revision grows whenever the token changes. The module reports the revision each request ran under: a
  variant of `call` returns it with the value (plain `call` returns only the value), and a stream that takes
  follow-ups sends it in its `started` event.
- When an endpoint must run under the session its operation started with, its revision is a required argument in
  the type, so the compiler enforces it, not an optional one checked against a list of paths. The module
  refuses a stale revision before anything is sent, so a follow-up never runs under another account. Other
  endpoints take no revision.
- Sign-in, sign-out, 401s and account changes are in [session](../front-end/session.md). The server side is in
  [auth](auth.md#sessions).

## API address

The build fixes the address, so the app parses it once at startup, or the build fails. Request code, and code that
opens a server route in the browser, gets the address only from that parsed value, with no not-configured branch. A
bad address is then one configuration error, not a network error on every request.

- A nonempty address in the build environment wins. Otherwise dev builds use the local server and bundled builds use
  the committed production address, so a locally built installer is the build users download.
- The address is HTTPS, or HTTP on a loopback host, with no user, query or fragment, because every request carries
  the token. Trailing slashes are dropped, and a base path is kept.
- The parsed address keys the token in OS secure storage, so each server keeps its own session.

## Add or change an endpoint

Change the contract first, so the client compiles against the final schema:

1. Edit the contract's `PlainEndpoint` or `StreamingEndpoint`: path, request and response schemas. Every endpoint is
   POST, because the request module only sends POST: a `PlainEndpoint` sets `method: "post"`, and a
   `StreamingEndpoint` has no method.
2. Add the endpoint to the catalog.
3. Typecheck the server, then the app. A shape mismatch, or a caller still passing the old payload, fails the app's
   typecheck at once.
