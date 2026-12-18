# TypeScript

TypeScript-only rules on top of [types](types.md), [edge](edge.md) and
[functions](functions.md). Those files own the shared rules: real states as
tagged unions, outside data kept `unknown` until decoded, no unchecked casts,
`any`, or non-null assertions, and exhaustive matches that end in
`satisfies never`.

## Narrow in this order

Prefer the earlier tool. Each later one asks the reader to trust more.

1. A switch or `if` on the union's tag.
2. The `in` operator: `"radius" in shape` narrows to the variants with that key.
3. `typeof` for primitives, `instanceof` for class instances.
4. A type guard, when the above cannot express the check.
5. A cast, only after a decoder or guard has proved the claim.

## Type guards verify the claim

A guard named `isX` or `hasX` must check everything its return type promises. A
guard that checks less is worse than a cast: the bug hides behind a name that
says it is safe. For outside data, use the project's decoder instead of a
hand-written property-by-property guard ([edge](edge.md)).

```ts
// Promises a full User but checks one key.
const isUser = (data: unknown): data is User => typeof data === "object" && data !== null && "id" in data;
```

When the type comes first, annotate the decoder with the type it proves, so the
compiler rejects a decoder that proves less than the type.

## Build the shape so the bad value cannot exist

Construct the type from parts that are all legal instead of checking a loose
type at run time.

```ts
type NonEmpty<T> = [T, ...T[]]; // an empty value cannot be written
type Pairs<T> = [T, T][]; // an even length cannot be broken
type Window = { start: POSIX; length: Duration }; // a negative range cannot be written

const isNonEmpty = <T>(xs: T[]): xs is NonEmpty<T> => xs.length > 0;
```

Narrow a plain array once where it arrives, then let `NonEmpty` carry the fact.

Keep the simplest type whose operations stay total. Keep `T[]` while every
operation on it works on an empty array. Strengthen it only where the loose type
forces a lie at a use site: `!`, `xs[0] as T`, or a "should never happen" throw.
Returning `T | undefined` is the other total signature.

```ts
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0); // [] is 0, fine
const newest = (sessions: NonEmpty<Session>): Session => sessions[0]; // no `!`
```

## `satisfies` instead of `as`

`satisfies` checks a value against a type without widening its literals.

```ts
const config = { theme: "dark", cols: 3 } satisfies Config; // config.theme is "dark", not string
```

## Derive types instead of declaring them

When a schema, generated client, or existing function owns a shape, derive from
it with `Pick`, `Omit`, `Parameters`, `ReturnType`, `Awaited`, or `typeof`
before writing a new interface. A second declaration drifts.

## Pass an object for several arguments

Pass one object when a function takes several arguments of the same type, so a
swapped pair does not compile and the call names each value. Keep positional
arguments on hot paths (per-frame rendering, tokenizers, parsers) where the
allocation matters.

```ts
openFile({ uri, selection: { startLine: 10, startColumn: 1, endLine: 10, endColumn: 1 } });
```
