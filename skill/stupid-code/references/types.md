# Types

Examples are TypeScript and illustrative; the same shapes work in any language
with tagged unions.

## Rules

- A guard inside the program usually means a type allows something the domain
  never means. Make it unrepresentable. The compiler checks a type; a reader
  has to check every guard, and copied guards drift apart.
- Model each concept as its real states, each carrying only its own data.
- Model each allowed change as a function from one state to the next. A change
  with no function can't happen.
- Give each function the narrowest type it needs, so the caller proves the
  precondition instead of the function checking it.
- Signs a type is too loose (ask which states are real; don't rewrite on sight):
  - impossible combinations: flags or optional fields where only some
    combinations mean anything
  - impossible absence: a check or fallback for a value that is always there
  - impossible values: a plain string or number where only some values are valid

## Impossible combinations

Before: a flag and an optional field must agree, so every reader re-checks.

```ts
type Invoice = { id: InvoiceId; isPaid: boolean; paidAt?: Date };

// billing.ts
if (invoice.isPaid && !invoice.paidAt) throw new Error("paid without date");
// receipts.ts
if (!invoice.isPaid || !invoice.paidAt) return null;
```

After: each state carries its own data. There is nothing left to check.

```ts
type Invoice = { status: "open"; id: InvoiceId } | { status: "paid"; id: InvoiceId; paidAt: Date };
```

Before: flags next to a phase, each meaningful in only one phase.

```ts
let phase: "idle" | "recording" | "stopping" = "idle";
let startedAt: number | undefined; // only while recording or stopping
let stopRequested = false; // same as phase === "stopping"
let flushing = false; // only while stopping
```

After: the data moves into the phase it belongs to.

```ts
type Recorder =
  | { phase: "idle" }
  | { phase: "recording"; startedAt: Instant }
  | { phase: "stopping"; startedAt: Instant; flushing: boolean };
```

## Transitions and narrowest input

Before: any code can set `status`, so each function checks it first.

```ts
type Doc = { status: "draft" | "review" | "published"; reviewer?: UserId; publishedAt?: Instant };

function publish(doc: Doc, now: Instant) {
  if (doc.status !== "review") throw new Error("not in review");
  if (!doc.reviewer) throw new Error("no reviewer");
  doc.status = "published";
  doc.publishedAt = now;
}
```

After: each state is a type, and each move is a function between them.

```ts
type Draft = { status: "draft"; body: Text };
type InReview = { status: "review"; body: Text; reviewer: UserId };
type Published = { status: "published"; body: Text; reviewer: UserId; publishedAt: Instant };

const submit = (doc: Draft, reviewer: UserId): InReview => ({ ...doc, status: "review", reviewer });
const publish = (doc: InReview, now: Instant): Published => ({ ...doc, status: "published", publishedAt: now });
// publish(draft, now) does not compile, so both checks are gone
```

Before: an unconfigured client still exposes `send`, so every caller must remember the flag.

```ts
type Mailer = { configured: boolean; send: (to: Email, body: Text) => Promise<void> };

function sendWelcome(mailer: Mailer, to: Email) {
  if (!mailer.configured) return;
  return mailer.send(to, welcome);
}
```

After: startup decides once. Code that sends asks for a mailer that can send.

```ts
type Mailer = { send: (to: Email, body: Text) => Promise<void> };
type Mail = { type: "on"; mailer: Mailer } | { type: "off" }; // built from config at startup

const sendWelcome = (mailer: Mailer, to: Email) => mailer.send(to, welcome);
```

## Impossible absence

Before: "not tracked yet" is not a state, so every field gets a default.

```ts
const entry = cache.get(id);
const version = entry?.version ?? 0;
const pending = entry?.pending ?? false;
const readAt = entry?.readAt ?? NEVER;
```

After: one lookup turns absence into a state; the rest reads real fields.

```ts
type Entry = { type: "untracked" } | { type: "tracked"; version: Version; pending: boolean; readAt: Instant };

const entryOf = (id: DocId): Entry => cache.get(id) ?? { type: "untracked" };
```

## Impossible values

Before: three time units in one interface, and `-1` as "none".

```ts
interface Clock {
  now(): number; // ms since epoch
  uptime(): number; // seconds
  sleep(ms: number): Promise<void>;
}
type Timezone = string;
const versionOf = (s: Sync) => (s.type === "synced" ? s.version : -1);
```

After: units and validity live in the type, and "none" is a state.

```ts
interface Clock {
  now(): Instant;
  uptime(): Duration;
  sleep(length: Duration): Promise<void>;
}
type Timezone = Nominal<string, "Timezone">; // only parseTimezone makes one
const versionOf = (s: Sync): Maybe<Version> => (s.type === "synced" ? Just(s.version) : Nothing());
```

## When the type is not yours

Keep the guard and name the type that causes it:

```ts
// `Profile.avatar` is optional in the generated API type, but the server
// always sends it. Remove this once the schema marks it required.
const avatar = profile.avatar ?? defaultAvatar;
```
