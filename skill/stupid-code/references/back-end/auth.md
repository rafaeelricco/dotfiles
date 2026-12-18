# Auth

Assumes: an event-sourced TypeScript server (aggregates, projections, an event store with event delivery).

## One guard pipeline

Every command, query and stream request passes one pipeline, and nothing calls a handler around it. Commands and
queries run it between decoding the body and the handler. A stream runs it for its ticket and again for the upgrade
([commands](commands.md)). The steps:

1. Parse `Authorization: Bearer <token>`, the only transport. A missing or malformed header means no session, the
   same as an unknown or expired token, so a broken credential is never repaired from another source.
2. Find the session. The lookup only reads.
3. Renew it if due, best effort: a failed renewal is logged and the request goes on.
4. Run the endpoint's guard on the caller. A guard reads only the caller and never touches the request or the reply.
5. Turn a denial into the reply.

## Guards

```ts
type Denied = Failure<"unauthenticated">; // Failure from @lib/error
type Guard<Proof> = (caller: Caller) => Result<Denied, Proof>; // Result from @lib/result
type ProofOf<G> = G extends Guard<infer Proof> ? Proof : never;
```

Skeleton: [templates](templates/auth-guard.md#auth-guards).

- The caller is a union: anonymous, carrying nothing, or signed in, carrying its `UserActor` (`@lib/actor`) and its
  session.
- A guard's success is the proof its handler receives, with one user and only what that guard proves. Its failure is
  a closed `Failure` union. The pipeline maps it to a status in one `Record<Denied["type"], …>`, so a new denial fails
  to compile until it has a status.
- `unauthenticated` is 401: an anonymous caller or a token that doesn't resolve. The app's answer to a 401:
  [session](../front-end/session.md#account-changes).
- Two guards: public (anyone) and authenticated (a signed-in caller). Behind the authenticated guard, the proof's
  user is the caller.
- Handler and controller types take the proof type, derived from the guard value, with no default. A controller
  that doesn't state it fails to compile, and a handler reads only what its own guard proves. Derive it once, in an
  alias named for what it holds (`Access`), and use that alias on both.

## Privileges

Build only the guards an endpoint uses. The first privileged endpoint adds, together, the privileged guard, its
privilege type, the role-to-privilege mapping and `Failure<"forbidden">` as 403 (signed in, missing the privilege).

- Privileges sit on the signed-in caller only, because an anonymous caller with privileges means nothing.
- Guards read privileges, never roles, so a guard written before a role mapping can't bypass it.
- Each new privilege is granted from the role mapping in the same change as the guard that checks it, because a
  privilege nobody grants still compiles and denies everyone.
- Only the guard module mints a proof, and it exports nothing that mints. A handler reads the proof from its typed
  argument and never re-derives what the guard proved. When a guard allows one of several privileges, the proof is
  a union the handler narrows, never a key it re-checks at runtime.

## Sessions

- A token is 32 random bytes, base64url. The session aggregate's id derives from the token's SHA-256, so no event,
  id or table holds the token.
- Expiry slides: `Duration.days(7)` idle, renewed once less than `Duration.days(6)` is left (at most about once a
  day), never past `Duration.days(90)` from sign-in. Events: started (user, idle expiry, cap), renewed (new idle
  expiry), ended.
- Authorization never reads a projection. The lookup loads the aggregate by the token's id and accepts it only while
  active and unexpired, so a sign-out holds the moment it commits, whatever event delivery does.
- The reply follows the write. A sign-in whose event fails to append returns no token. A sign-out that fails returns
  500, and the token keeps working.
- Listing or ending all of a user's sessions reads a sessions-by-user projection and loads each session, so a session
  started a moment earlier may be missing until event delivery catches up.
- An open stream re-reads its session before its first event and every 15 seconds. Once the session is ended,
  expired or unreadable, the handler is cancelled and the socket closes with code 4401 and no last event.
- An authenticated handler gets the caller's session from its proof. Sign-out, sign-out everywhere and session
  listing act on it and take no user id or token.
- Only sign-in commands start a session. Starting never reuses the request's token, so a token planted before
  sign-in can't become a signed-in session. Sign-in replies `{ userId, token }`, and the app keeps the token as in
  [client usage](client-usage.md#session-token).

## Secrets and one-time codes

- A secret (session token, one-time code, PKCE verifier, provider code or token) appears only in the reply or page
  that hands it to its holder. Logs, events and ids hold at most its digest. Provider secrets the server keeps stay
  sealed ([conventions](conventions.md#layers)).
- A one-time code is stored only as a digest, expires, and is usable once. Its lifecycle is a union of states, and one
  function maps a code and the current time to live, locked, expired or used, so sending and consuming read the same
  answer ([types](../types.md)).
- Every code failure (wrong, expired, used, locked, or a wrong verifier) answers one 401 `invalid_code`, so the reply
  never tells which check failed.
- A wrong guess's count, or a burned code, is an event that commits with the refusal, so a guess limit holds across
  requests ([commands](commands.md#parse-decide-emit)).

Emailed login codes:

- Six random digits, one aggregate per email, `Duration.minutes(10)` to live, five wrong guesses at most.
- The digest is HMAC-SHA256 of `<email>\n<code>` under a server secret, so a leaked event can't be brute-forced back
  into live codes the way a plain hash of six digits could. Digests are compared in constant time.
- The secret is configuration parsed at startup: required in production, a fixed development key otherwise
  ([services](services.md#environment)).
- Sending does nothing inside the resend cooldown or once the live code is locked. The cooldown,
  `Duration.seconds(30)`, is exported from the endpoint's contract, so server and app share one value.

## Sign-in through an OIDC provider

The system browser, not the app, talks to the provider. The flow is two browser navigations, so it is two plain GET
routes outside the POST endpoint catalog.

```text
app: random PKCE verifier; opens <start>?challenge=<base64url sha256(verifier)> in the system browser
GET <start> ─▶ cookie { state, nonce, server's provider verifier, challenge }, 302 to the provider
provider ─▶ GET <callback> ─▶ parse, exchange, find or create the user, issue a handoff code bound to the challenge
  ─▶ HTML page opening app://auth?code=…   (app://auth?error=cancelled|failed|unavailable on failure)
app: POST exchange { code, verifier } ─▶ { userId, token }
```

- A browser callback never acts as the user, because the browser is not the app. It parks its result behind a
  short-lived one-time code that the app redeems with its PKCE verifier, or with its session when it links an
  account.
- The start route parses the challenge (43 base64url characters) into an `Id` and refuses a missing or malformed one.
  The cookie is unsigned, so the callback parses query and cookie once, with the same parsers, into one record before
  any exchange. It refuses a `state` that differs from the cookie's, so only the browser that started the flow can
  finish it.
- The provider client is the edge. Startup builds it as a `Maybe`, `Nothing` without credentials, and then both
  routes answer `unavailable`. Its exchange takes the parsed callback record and owns every claim check: the ID
  token's signature, issuer, audience and expiry, the nonce, and a verified email (an unverified one is refused
  outright). It returns `{ email, name: Maybe<string> }` with the email already parsed, so callers never re-parse it.
- The handoff code is keyed by the challenge and lives two minutes. Redeeming needs the code and the verifier that
  hashes to the challenge, and a wrong verifier leaves the code alone. The exchange endpoint is public, because the
  code and verifier are the proof.
- Browsers may block redirects to an app's URL scheme, so the routes reply with an HTML page that carries the typed
  outcome and a link back to the app.
- A verified email, from a login code or the provider, reaches one find-or-create keyed by an id derived from the
  email, so both sign-in methods reach the same user ([domain](domain.md#deterministic-ids)).

When the app links an external account, each user has one link attempt. The state sent to the provider and the
finish code the callback returns both carry its id, so the callback finds the attempt without a session and runs no
guard: it only parks the provider's code, sealed, for the signed-in app's finish command. On an error it cancels only
a live, unparked attempt, so a replayed callback can't undo a parked or claimed one. A finish code from another
user's attempt burns that attempt. Finish saves the grant only while its attempt is current, so a stale finish never
overwrites a newer grant. If the save fails, finish revokes the new token, so no live grant exists that the app can't
see or disconnect, but not when that would also kill a grant still stored for the same provider account. A grant with
fewer scopes than requested is still stored, and the app is told which scopes are missing. Disconnecting forgets the
account's sealed secrets in the same transaction as its event.

The app side is in [session](../front-end/session.md).

## Development-only paths

A development build can't receive the app link, so it polls a claim endpoint with its verifier. That endpoint is
development-only and mounted only outside production ([services](services.md#environment)).

## Review checklist

Only what the compiler can't check:

- [ ] The endpoint runs through the pipeline, and nothing calls its handler around it.
- [ ] Its guard reads nothing but the caller.
- [ ] A new privilege is granted from the role mapping.
- [ ] A public endpoint that reads or writes user data says why in the PR.
- [ ] A new one-time code is stored only as a digest, expires, and is usable once.
