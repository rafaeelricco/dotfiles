# Types

Examples are TypeScript and illustrative; the same shapes work in any language
with tagged unions. `Id<Tag>`, `Maybe`, `Result`, `POSIX` (an instant) and
`Duration` stand for the project's own types.

## Rules

- A guard inside the program usually means a type allows something the domain
  never means. Make it unrepresentable. The compiler checks a type; a reader
  has to check every guard, and copied guards drift apart.
- Model each concept as its real states, each carrying only its own data.
- Type each transition from its required source state to its destination.
- Give each function the narrowest type it needs, so the caller proves the
  precondition instead of the function checking it.
- Preserve that proof through the call chain. Infer types from the schema or contract that owns the shape.
  Keep unknown input unknown until decoded and preserve generic inputs through type parameters.
  Never bypass a missing proof with an unchecked cast, a non-null assertion or TypeScript's `any`.
- Signs a type is too loose (ask which states are real; don't rewrite on sight):
  - impossible combinations: flags or optional fields where only some
    combinations mean anything
  - impossible absence: a check or fallback for a value that is always there
  - impossible values: a plain string or number where only some values are
    valid, or whose unit lives in a comment

## Impossible combinations

Keep the payment date on the paid variant so readers never reconcile a flag with an optional field.

```ts
type Invoice = { status: "open"; id: Id<"Invoice"> } | { status: "paid"; id: Id<"Invoice">; paidAt: POSIX };
```

## Transitions and narrowest input

Accept only the source state and return the destination state, so callers prove the transition is legal.

```ts
type Draft = { status: "draft"; body: Text };
type InReview = { status: "review"; body: Text; reviewer: Id<"User"> };
type Published = {
  status: "published";
  body: Text;
  reviewer: Id<"User">;
  publishedAt: POSIX;
};

const submit = (doc: Draft, reviewer: Id<"User">): InReview => ({
  ...doc,
  status: "review",
  reviewer,
});

const publish = (doc: InReview, now: POSIX): Published => ({
  ...doc,
  status: "published",
  publishedAt: now,
});
// publish(draft, now) does not compile, so both checks are gone
```

Keep the source state as the transition's input even when the result copies nothing from it: the parameter is the
proof the transition is legal, so don't drop it to quiet an unused-parameter warning. Build the result from it where
it has data to carry (`...doc`); where it has none, prefix the name with `_`, the convention linters skip.

Build optional capabilities at startup. Consumers that send mail take a configured mailer.

```ts
type Mailer = { send: (to: Email, body: Text) => Promise<void> };
type Mail = Maybe<Mailer>; // built from config at startup

const sendWelcome = (mailer: Mailer, to: Email) => mailer.send(to, welcome);
```

## Impossible absence

Represent a cache miss once so defaults cannot fabricate tracked fields.

```ts
type Entry = { type: "untracked" } | { type: "tracked"; version: Version; pending: boolean; readAt: POSIX };

const entryOf = (entry: Entry | undefined): Entry => entry ?? { type: "untracked" };

// The caller owns the cache.
const entry = entryOf(cache.get(id));
```

## Impossible values

Normalize and validate an address on entry so signup and invites identify the same account.
`Email.parse` runs once, where the address enters ([edge](edge.md)).
Only it can make an `Email`, so code that takes one checks nothing.

```ts
// email.ts
export class Email {
  readonly #value: string; // a look-alike `{ value }` is not an Email
  private constructor(value: string) {
    this.#value = value; // only parse makes one
  }

  static parse(raw: string): Result<{ type: "invalidEmail" }, Email> {
    const value = raw.trim().toLowerCase();
    return /^[^@\s]+@[^@\s]+$/.test(value) ? Success(new Email(value)) : Failure({ type: "invalidEmail" });
  }

  get value(): string {
    return this.#value;
  }
}

// signup.ts
const signUp = (email: Email): Promise<Account> => accounts.create(email);
// invite.ts
const invite = (email: Email, team: Id<"Team">): Promise<Invite> => invites.create(email, team);
// signUp("Ana@Acme.com") does not compile, so both checks are gone
```

Convert a typed duration at each API call. Redis expects seconds and the cookie API expects milliseconds.

```ts
const SESSION_TTL = Duration.days(30);

await redis.set(key, token, { EX: SESSION_TTL.asSeconds() });
res.cookie("session", token, { maxAge: SESSION_TTL.asMilliseconds() });
// { maxAge: SESSION_TTL } does not compile
```

## When the type is not yours

A library, the platform, or a read shared by every caller can type a value
more loosely than your call site needs. If the value came over the wire, parse
it at the edge into your own type instead ([edge](edge.md)). Otherwise keep one
guard where the value enters, name the invariant that rules the case out, and
fail loudly.

A guest fallback would hide a broken session invariant. Name it where the read enters.

```ts
// `users.get` returns `Maybe<User>` for any id, but a session is only issued
// for a user that exists.
const me = users.get(session.userId).expect("session user missing");
```
