# Documentation

Assumes: a TypeScript app and server in one repository, sharing `@lib`.

A header explains the module’s role and execution before the reader reaches its exports.

## Where

- Every module in the app, server and `@lib` source carries one. The app's entry file and test files may omit it, and
  so may files outside the source folders (tools, configuration, prototypes).
- In the app and the server, the header is the only comment in JavaScript and TypeScript, in every file: declaration
  files, tests, prototypes, tools, configuration and script embedded in HTML. [Time](time.md) has its own
  `// plain ms:` marker.

## Shape

Role alone by default. Add the later parts, in this order, only when a reader needs them:

1. **Role**: one sentence ending in a period, naming what the file is.
2. **Owns**: a short paragraph on what the main export owns and what it guarantees its callers.
3. **Flow**: an ASCII diagram of the call path, only when the file runs several stages or branches. Number the stages
   when they run in order.
4. **Failures**: closing lines naming what each failure becomes, as the value or error the caller sees.

A type, schema or data file stops after Role, or Role and one sentence.

## Syntax

- A `/* … */` block on line 1, a blank line, then the `export { … }` list. `/*` and `*/` sit on their own lines, and
  the text starts at column 0 with no `*` gutter, so a diagram copies out as is.
- For a header, run `python3 <skill-dir>/scripts/check_header.py FILE` to check line count, width and indentation.
- Identifiers in backticks. Indent a diagram 4 spaces and draw it with `|`, `|--`, `-->`, `+-->` and `v`.

## Leave out

- Args and returns lists, author, date, license, change history. An existing upstream attribution stays.
- Function-level narration, implementation justifications and workaround notes.
- What the export list or the imports already say.
- Line-level steps, which drift with the code. Name stages and outcomes instead.

## Imports and exports

- Import internal modules through the project's configured path aliases, such as `@lib/<module>`, never a relative
  path.
- An exported TypeScript module names its exports in one `export { … }` list, before the imports. Mark type exports
  with `type` and list them before value exports. No `export` on a declaration, no `export default`.

## Example

```ts
/*
The payment provider client: charges, refunds and their status.

Every call resolves to a `Future<PaymentFailure, T>`; nothing here throws or returns an undecoded body.

    payments.<call>(...)
        |-- 1. send()               post the request to the provider
        |-- 2. paymentFailureOf()   a refusal or a network error --> PaymentFailure
        |-- 3. s.decode()           check the reply body against its schema
        v
    T

A body that fails its schema becomes the `unexpectedReply` case.
*/

export { payments };
```
