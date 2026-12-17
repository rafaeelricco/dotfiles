# Shared library: values

Assumes: TypeScript compiled with `erasableSyntaxOnly`.

App and server share these APIs. See [failures](../failures.md) and [time values](../time.md).

## Types

- An entity id is `Id<Tag>` from `@lib/id`, tagged with a string literal (`Id<"Order">`) so ids of different entities
  never assign to each other. Never a hand-made `string & { __brand }`, whose names collide and let raw strings slip
  in.
- `Id.schema<"Order">()` decodes the wire string to an `Id<"Order">` and encodes it back. Logic passes the typed id;
  take `.value` only at a boundary that needs the raw string.
- `erasableSyntaxOnly` rejects TypeScript syntax with runtime output. Declare fields and assign them in the
  constructor, never as a parameter property (`constructor(readonly id: Id<"Order">)`). A closed set is an `as const`
  tuple with its union derived as `(typeof VALUES)[number]`, or an `s.stringEnum` schema when it is stored
  ([domain](../back-end/domain.md#aggregates)), never an `enum`.
- Top-level functions declare their return types; components may infer theirs.
- An exhaustive match is a `switch` on the tag ending `default: return x satisfies never`, never `const _: never = x`
  or a `throw`, so a new case fails the build until every match handles it
  ([functions](../functions.md#default-swallows-new-states)). A one-case union can't narrow to `never`, so its switch ends
  `return x.type satisfies never`. A union of classes, the lib's class variants included, has no tag: `switch (true)`
  with one `case x instanceof X:` per class, ended the same way.

## Maybe

`Maybe<T>` from `@lib/maybe` is absence as a normal outcome: `Just(value)` or `Nothing()`. Absence is `Nothing()`, never
an empty placeholder value, which would pass for a real one.

- `instanceof Just` and `instanceof Nothing` narrow the type. `isJust()` and `isNothing()` return a plain boolean: fine
  as a condition, but they don't narrow.
- `.map` transforms a present value; `.chain` takes a function that returns a `Maybe`. `.withDefault(fallback)`
  unwraps, `.maybe(default, fn)` folds into another type, and `.alt(next)` takes the next `Maybe` in a fallback chain.
- `catMaybes(xs)` keeps the present values; `mapMaybe(xs, fn)` maps and filters in one pass.
- At a boundary, `fromOptional` reads `undefined` and `fromNullable` reads `null`; keep omission and `null` apart when
  the contract gives them different meanings. `.asNullable()` goes back to `T | null`.
- `.expect(message)` throws, so use it only for an invariant the caller already guarantees.

## Result

`Result<E, T>` from `@lib/result` is the outcome of a synchronous step that can fail: `Success(value)` or
`Failure(error)`.

- `.either(onFailure, onSuccess)` handles both branches. `.map` transforms the success, `.mapFailure` translates the
  error, `.withDefault((error) => fallback)` collapses to a value (a function of the error, unlike `Maybe`'s), and
  `.chain` composes fallible steps, stopping at the first `Failure`. `traverse` does the same over a `List`,
  `traverse_` over an array.
- When to fail instead of throwing, and where `try/catch` belongs: [errors](../errors.md). `.unwrap()` counts as a
  `throw`; fold a `Result` instead.
