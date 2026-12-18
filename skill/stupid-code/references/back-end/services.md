# Services

Assumes: an event-sourced TypeScript HTTP server for a desktop app, with a SQL event store and a document read store,
run in containers whose deploy file supplies the environment, and the shared `@lib`.

Services wrap the outside world: the stores, mail, identity providers and other external APIs.

## Startup builds everything once

- The composition root builds clients and the transaction runner once per process. Bind the operations the
  API or worker needs there, so no request constructs a client.
- Startup is one `Future<Error, Dependencies>`: it creates the store clients, prepares each store's schema, the job
  queue and the operational tables (receipts, sealed secrets), then forks once. A rejection exits the process before
  it serves.
- Build separate command and query contexts. When a dependency can both read and write, expose its read
  function to queries. Picking the whole dependency would also expose its writes.
  Each [handler](conventions.md#handlers) declares its own subset.
- Operational tables hold no domain truth, which lives only in events.

## Environment

- The environment is decoded once at startup into precise types: a closed mode, `Maybe` for an optional integration,
  parsed lists and keys ([edge](../edge.md)). A value that fails to parse stops the process before it serves,
  instead of failing inside a request.
- The decoder states what production requires, so a missing secret stops a production start. Outside production every
  value has a local default, so a local run needs no env file.
- A local default points at the local stand-in service (mail catcher, local database), so a service has one
  implementation and no "not configured" branch.
- Only the decoder reads the raw environment, and only the composition root reads the decoded one. A builder takes its
  settings as parameters, such as `smtpMailer(url, from)`, so a test passes its own ([functions](../functions.md)).
- The composition root decides each difference between modes once, when it builds a service or mounts a route; no
  other code reads the mode or tests for `""`. Development-only behavior is its own endpoint or dependency, mounted
  only outside production, and an optional input field never switches a command into a different one.

```ts
import * as D from "@lib/json/decoder";
import { Just, Nothing } from "@lib/maybe";

type Mode = "development" | "test" | "production";

// unset and "" are the same absence
const optional = D.optionalDefault("", D.string).map(v => (v === "" ? Nothing<string>() : Just(v)));
const nonEmpty = D.string.chain(v => (v === "" ? D.fail<string>("is empty") : D.succeed(v)));
// production must set it; elsewhere absence takes the local stack's value
const setting = (mode: Mode, local: string) =>
  mode === "production" ? nonEmpty : optional.map(v => v.withDefault(local));

const envDecoder = D.object({
  NODE_ENV: D.optionalDefault<Mode>("development", D.stringEnum(["development", "test", "production"])),
}).chain(({ NODE_ENV: mode }) =>
  D.object({
    mode: D.succeed(mode),
    MAIL_URL: setting(mode, "smtp://mail-catcher:1025"),
    PAYMENTS_API_KEY: optional, // an optional integration: Maybe<string>
  }),
);
```

### Add an env var

1. Add it to the decoder with its type, its local value and whether production requires it.
2. List it in the example env file if a developer sets it.
3. Pass it to the container in the deploy file. When production requires it, refuse a missing value there too
   (`${VAR:?}`), so the deploy stops before the container starts, and keep the value in the server's env file, never in
   git.

## Integrations

- An optional integration is a `Maybe<Client>` that startup builds from its decoded settings. Code that needs the
  client takes the client ([types](../types.md#transitions-and-narrowest-input)), and a route reachable without one
  maps `Nothing` to its own reply (a 503, an error redirect).
- A command calls external providers outside the event-store generator
  ([commands](commands.md#effects-outside-the-store)); a reaction follows the receipt rules
  ([consumers](consumers.md#receipts-one-transaction-with-the-effect)).
- A callback URL is the configured public API URL plus its path, so it keeps any path prefix.
- Sealing keys are versioned and parsed once, and every store that seals secrets receives the same parsed keys.
  Removing a key version makes every secret sealed with it unreadable.
- A stored credential goes only to its provider's fixed addresses, held in code.
- CORS is mounted ahead of every route. It answers each preflight with 204 and allows `Authorization` and
  `Content-Type` for the app's webview origins, which are fixed and so built in, and for any the environment adds, so
  an env file can't lock the app out.

## Store access always cleans up

- Acquire pooled clients, sessions and transactions inside the lazy `Future`, so each fork runs the acquisition and its
  queries again.
- Release with `Future.bracket`, which runs on success, failure and cancellation. Roll back on every exit that did not
  commit. If cleanup fails, log it and return, so the caller sees the original failure.
- Each store wrapper owns that bracket: the SQL wrapper brackets the pooled client and its transaction runner adds
  commit and rollback; the read store's runner brackets its session and ends it on release. Raw clients stay private
  to their wrapper, so the compiler, not review, rejects raw access.
- One read-store transaction runner is exported as both reader and writer, since the store satisfies both, and each
  caller asks for the narrower one.
- Use a short read-committed transaction only for an independent service write. When a row change and
  its event must succeed together, expose the row change as a store operation on the event store's
  [repeatable-read transaction](domain.md#conflicts-and-retries). For example, delete a disconnected
  account's sealed secret and append its secret-free event on that same transaction. Either failure
  rolls back both writes.

## Logs

- The logger is the only way to log, so every entry has the format and request fields below.
- Call it as `log.warn("Msg", { id })` or `log.warn("Msg", error, { id })`. A field holds one scalar (string, number,
  boolean or null); log a typed failure by its `type`.
- The error argument is an `Error`: a caught or rejected value goes through `toError` (`@lib/error`). The logger
  writes only its `name`, `message`, `status`, `code` and `stack` as flat `error.*` keys, and the same for up to five
  causes (`error.cause1.*` … `error.cause5.*`).
- In production each entry is one flat JSON line; elsewhere it is `level msg key=value …`. A production line past the
  log driver's line limit would be split and could no longer be filtered, so then every string is cut to 500
  characters and the line gets `truncated: true`.
- The request log, mounted ahead of every route, gives each request an id and writes one `request` entry (status, ms,
  aborted) when it ends. Every entry made during a request carries `requestId`, `method` and `path`, and `userId` once
  the auth guard resolves the session.
- Shared code logs the failures it handles: session lookups, read-store reads, streams that end `failed` (with the
  typed failure) and every external provider error (with its raw status and message). A handler logs only a failure it
  swallows itself.
- Never log request bodies, user or model text, file contents, keys or tokens.
- Production logs go to the host's log store, outside the container, so they survive deploys.

## Local stack

- There is no seeded user: sign in through the real flow with any address, since local mail lands in the mail catcher
  and never leaves the machine. A script requests a code, reads it from the catcher's API and trades it for the
  session. The code is mailed after the reply, and a resend inside the cooldown
  ([auth](auth.md#secrets-and-one-time-codes)) mails nothing, so wait for a new message instead of taking the newest
  one at once.
- The integration test stack: [testing](testing.md#tiers).
