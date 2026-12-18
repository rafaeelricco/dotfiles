# Time: `POSIX` and `Duration`

Assumes: a TypeScript app and server that share `@lib`.

An instant is a `POSIX` and a length of time is a `Duration`, both from `@lib/time`, never a plain number, so the unit
travels with the value ([types](types.md#impossible-values)). Anything encoded (events, endpoint contracts, read models) uses
`POSIX.schema` and `Duration.schema`.

- Convert only in the call to a platform or third-party API that takes milliseconds or a `Date`: `posix.value`,
  `posix.toDate()`, `duration.asMilliseconds()`. Never store the converted number on the way there.
- A field that can't change yet stays a number, marked `// plain ms: <reason>` where it is stored.
- Animation and CSS timings, which only the platform reads, stay plain milliseconds.
- A form's `DateOnly` and `TimeOfDay` become a `POSIX` at submit through
  `POSIX.fromLocalDateAndTime(date, time, timezone)`. It returns a `Maybe<POSIX>`: `Nothing()` when the zone is
  unknown or that local time doesn't exist, as in a daylight-saving gap.
- In the app, read the current instant from the injected clock, not `POSIX.now()`, and give a wake-up (a poll
  interval, a deadline) to the injected clock as a `Duration` ([app architecture](front-end/architecture.md#architecture)).

## API

- `POSIX` holds epoch milliseconds as `readonly value` and has no `asMilliseconds()`. Arithmetic stays typed:
  `addDuration`, `subtractDuration`, and `difference`, which returns a `Duration`.
- `Duration` is built only by its factories (`Duration.milliseconds`, `seconds`, `minutes`, `hours`, `days`) and
  converts with `asMilliseconds()`, `asSeconds()` and the other `as…` methods.
- `Duration.schema`'s wire form is an ISO-8601 string.
- `TimeOfDay` has no comparator: compare `.seconds`.
