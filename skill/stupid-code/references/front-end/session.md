# Session

Assumes: a desktop app whose windows are separate webviews sharing web storage, OS secure storage and a cross-window
event channel.

## One owner

One session module owns the session state, its cache, sign-in, sign-out, the account events and stale replies. The
request module owns the token ([client usage](../back-end/client-usage.md#session-token)). Each window's root
component starts the module's listeners, is its only subscriber, and passes the session down as a prop, so a window
holds one copy.

The session is one union of the states the flow shows ([types](../types.md)):

```ts
type Session =
  | { type: "Checking" } // nothing cached, first check running
  | { type: "Unreachable"; error: FetchError<unknown> } // the check failed, nothing cached
  | { type: "SignedOut" }
  | { type: "Cached"; user: UserActor } // valid cache rendering, who-am-I not yet replied
  | { type: "SignedIn"; user: UserActor }; // who-am-I confirmed the user
```

- A valid cached session starts as `Cached` and renders while the who-am-I query checks it. The query moves it to
  `SignedIn`, or on an anonymous reply clears the cache and signs out. A transient failure leaves it `Cached`.
- Each window that offers sign-in creates its own progress store and resets it on sign-in. Only views shown
  while signed out read it. Keep these stores out of any global registry.
- The cache is one web-storage entry, the who-am-I reply's user, encoded and decoded with that reply's schema. The
  storage event updates the other windows; it never fires in the writer, which updates on publish.

## Token, verifier and stale replies

- The token and the PKCE verifier each get a nominal class in the style of `Id`, whose schema rejects a bad
  format (`s.string.chain(…)`). The sign-in replies and the secure-storage reads decode with it, so later code never
  re-tests the format and a malformed reply is an `UnableToDecode` ([edge](../edge.md)).
- One generation counter counts identity changes. A sign-in or who-am-I reply started under an older generation is
  dropped, so a sign-out, sign-in or account change that lands meanwhile wins.
- The token's revision is its own type, and the who-am-I call reports `Maybe<Revision>`, `Nothing` when it sent no
  token. An anonymous reply forgets the token only while that revision is current, so a newer sign-in survives. That
  forget is its own function (for example `forgetCredentialIf(revision)`), not an optional argument of sign-out's.

## Sign-in

Every sign-in stores the token, broadcasts the account change, then loads the user with the who-am-I query.
For an OIDC provider ([auth](../back-end/auth.md) has the flow), the app keeps its verifier (32 random bytes,
base64url) with its expiry in OS secure storage, so the window that receives the link can redeem the code. App links
go to one window that lives as long as the app, so a link always finds a listener. A failed attempt is broadcast,
because the sign-in form may be in another window.

## Account changes

- The account-change event carries no payload, so the token never travels in an event. The window that changes the
  token sends it, and every window then reloads the token from secure storage and reruns the who-am-I query. A 401 on
  a protected request while signed in also starts a recheck.
- Only the session module listens to it, because a window runs one event's listeners in no fixed order and a store
  listening itself could read with the old token. After the reload, the module calls its credential-change
  subscribers once per account-change event, and not again from the cache's storage event.
- Each account-owned store has one action named for its effect that drops the account's data and stops its in-flight
  work (for example `forgetAccount()`). The store never imports the session module, so the window's composition root
  picks which stores forget when: after a credential change, or when the signed-in user changes (deduplicated by user
  id).
- Data persisted locally for an account records the `SignedIn` user that owns it, and a different `SignedIn` user
  deletes it, so no account reads another's. A `Cached` user never deletes it.

## Sign-out

Sign-out is local-first: clear the session, forget the token, broadcast the account change, then call the server's
sign-out with the forgotten token. A failed server call is ignored, so there is no sign-out error state. If secure
storage can't delete the token, the next account change reloads it and the who-am-I query restores the session.

## Review checklist

Only what the compiler can't check:

- [ ] The token reaches only OS secure storage and the request module's memory cell: no web storage, event payload or
      log.
- [ ] Every window that builds an account-owned store has it forget after a credential change or a change of
      signed-in user.
