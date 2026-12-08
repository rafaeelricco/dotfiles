# Names

## Rules

Readers trust the name before they read the body.

- Values and pure functions: named for what they return. `total(order)` or
  `totalOf(order)`, not `getTotal`.
- Verbs only for effects: `saveOrder`, `sendEmail`. They show where the code
  touches the outside world.
- Edge conversions: `parseOrder`, `toDto`, `fromRow`.
- Predicates: `isExpired`, `hasAccess`.
- Vague words (`handle`, `process`, `manage`, `data`, `info`, `util`) mean the
  thing has no single job yet. Find the job first.

## Examples

| Before                    | After                                      | Why                           |
| ------------------------- | ------------------------------------------ | ----------------------------- |
| `getInitialState(config)` | `initialState(config)`                     | Pure: named for the value     |
| `getValues(form)`         | `valuesOf(form)`                           | Pure: "x of y"                |
| `checkExpired(token)`     | `isExpired(token)`                         | Predicate reads as a question |
| `handleSpeechFailure(f)`  | `restartSpeech(f)` / `showSpeechError(f)`  | Name the effect it has        |
| `processOrder(body)`      | `parseOrder` → `saveOrder` → `sendReceipt` | "process" hid three jobs      |
| `userData`, `orderInfo`   | `user`, `order`                            | `data` and `info` add nothing |
