# Failures

Assumes: a TypeScript app and server that share `@lib` and exchange JSON over HTTP.

The rules for what a failure is and how it is handled are in [errors](errors.md). On this stack, a domain failure
is a union of `Failure<"case", payload>` from `@lib/error`, so it serializes to JSON. Reserve native `Error` for
platform failures such as aborts.

## Define

```ts
type PrintFailure =
  | Failure<"rejected", { message: string }>
  | Failure<"tooLong", { pages: number; maxPages: number }>
  | Failure<"cancelled">;
```

A native shell's error enum is tagged by `type`, maps case for case and decodes with an `s.discriminatedUnion` schema.

## Build

`failure("rejected", { message: describe(error) })` builds the frozen value, and `failure("cancelled")` a case with no
payload. `describe(unknown)` is the only way to turn a caught or rejected value into text, because it also handles an
`Error`, a cycle and a bigint; never hand-roll `typeof x === "string" ? x : JSON.stringify(x)`.

## Handle

Match on `type` as [lib](lib/values.md#types) shows. When a message function is needed is in [errors](errors.md).

## Carry

- In a `Future`, the failure is the rejection type: `Future<PrintFailure, T>`.
- Across a `Promise` or an async iterator, reject or throw the failure itself. The catching side reads it back with
  the type's schema: `s.decode(schema, caught).withDefault(() => fallback)`.
- A library that throws its own errors gets one `<x>FailureOf(thrown: unknown)` at its wrapper. It decodes the failure
  the wrapper threw, then the library's known error shape, and turns anything else into a fixed case.
- In screen state, a failed load stays typed as `Failed(error)` in its `RemoteData` ([pages](front-end/pages.md#render)).

## Across the wire

Every non-2xx reply has one shape:

```json
{ "error": { "message": string, "details"?: <the endpoint's failure> } }
```

- `message` is text for a person; code decides on the failure's `type`.
- `details` is present only when the endpoint declares a failure type.
- A redirect carries its failure's `type` as a query value, and an `s.stringEnum` schema of the cases, mapped onto
  `failure(type)` with `.dimap`, turns it back into the failure.

Each side's part: a command's refusals, their replies and its transaction in [commands](back-end/commands.md); server
faults in [conventions](back-end/conventions.md#handlers); a failure that is part of the answer in
[queries](back-end/queries.md#failures) and a stream's terminal `failed` event in
[commands](back-end/commands.md#stream-endpoints); projections and reactions in
[consumers](back-end/consumers.md#delivery); decoding a refusal in the app in
[client usage](back-end/client-usage.md#failures).
