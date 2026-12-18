# Templates

Assumes: an event-sourced TypeScript server with commands, queries, WebSocket streams, aggregates and events, using `@lib/endpoint` and `@lib/json/schema`.

Skeletons to copy, written for a sample orders feature. Rename, drop the `//` comments, and keep the [file header](../../documentation.md#shape) and export list. `@lib` imports, contracts and schemas are exact. `@be/` stands for the project's server alias. Names outside `@lib` (handler, controller, store, the event and aggregate base classes, the drain helper) stand for the project's own framework. Env vars: decoder entry and steps in [services](../services.md#environment) and [Add an env var](../services.md#add-an-env-var).

Register each piece in the places [conventions](../conventions.md#registration) lists, and nowhere else, not even in a test ([testing](../testing.md#writing-a-test)).

## Shapes

- Command contract, operation and controller → [command](command.md)
- Query controller → [query](query.md)
- Stream → [stream](stream.md)
- Auth guards → [auth guard](auth-guard.md)
- Aggregate, events → [aggregate](aggregate.md)
