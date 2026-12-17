# Errors

## Rules

- A failure the caller can act on (invalid input, missing data, a refusal) is a value in the return type. A `throw` is
  for a broken invariant, which no caller can handle.
- Model a function's failures as a tagged union, one case per way it can fail. The payload holds the data a message or
  a decision needs, never a pre-built string.
- Decide on the tag, never on message text or a string code: text is for people and changes freely.
- Match failures exhaustively ([functions](functions.md#default-swallows-new-states)), so a new case breaks the build
  until every caller handles it.
- When the task shows a failure to a person, write one message function per failure type, beside the type. Callers
  show its text and never read fields to build their own. A failure nothing shows needs no message function.
- Catch only around a call that throws (the platform, a library), and convert there into the failure type. Catch the
  exceptions it documents, not every exception: a catch-all also swallows your own bugs. Never wrap code that already
  returns failures in a `try`.
- A caught value is unknown. Convert it in one place, reading only fields you trust; never copy a library message that
  can quote a secret into a payload.

## A union, not a string

```ts
type PrintFailure =
  { type: "rejected"; message: string } | { type: "tooLong"; pages: number; maxPages: number } | { type: "cancelled" };

function printFailureMessage(f: PrintFailure): string {
  switch (f.type) {
    case "rejected":
      return f.message;
    case "tooLong":
      return `${f.pages} pages exceed the limit of ${f.maxPages}`;
    case "cancelled":
      return "Printing was cancelled";
    default:
      return f satisfies never;
  }
}
```

## Catch at the throwing call

```ts
const readText = async (path: string): Promise<Result<ReadFailure, string>> => {
  try {
    return Success(await fs.readFile(path, "utf8"));
  } catch {
    return Failure({ type: "unreadable", path });
  }
};
// parseConfig returns its own Result, so it stays outside the try
```
