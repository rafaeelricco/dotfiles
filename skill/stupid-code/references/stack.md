# `@lib`/`@ui` stack

Check actual imports, APIs and local architecture rules. Apply a reference only where its assumptions hold.
An alias alone doesn't identify a library. A server using the shared `@lib` can follow the server routes without a UI.

- App UI → [front-end/index.md](front-end/index.md)
- Server, its endpoints, or agent tracing → [back-end/index.md](back-end/index.md)
- Both (an app change needs a server change) → both
- `Id`, a closed set, exhaustive matching, `Maybe`, `Result` → [lib/values.md](lib/values.md)
- `RemoteData`, `Future` → [lib/async.md](lib/async.md)
- `List`, `TreeMap` → [lib/collections.md](lib/collections.md)
- Decoding, encoding, a schema, a field that may be missing or null → [lib/schemas.md](lib/schemas.md)
- A failure's `@lib` shape, building, carrying, or wire form → [failures.md](failures.md)
- An instant or a duration in a field, constant, or schema → [time.md](time.md)
- Create a file, change what it owns, add an import or export, or write or review comments →
  [documentation.md](documentation.md)
