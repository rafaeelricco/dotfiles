# App — router

Assumes: a React app on the UI kit.

## Shape of the app

- A desktop entry can select a window by its shell label. That window may compose several pages or features
  ([ownership](../ownership.md#frontend)).
- Server endpoints go through the request module ([client usage](../back-end/client-usage.md)). Native calls go
  through typed adapters ([architecture](architecture.md#code-locations)). Both return a `Future`.
- Provider calls and agents run on the server, so a provider credential never reaches a webview
  ([commands](../back-end/commands.md#effects-outside-the-store)).
- The account session has one owner ([session](session.md)).

## Route

| Task                                                                                                                        | Read                                                                  |
| --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| A window, a read that fills a `RemoteData` cell, or state that a window's regions share                                     | [pages](pages.md)                                                     |
| A form: fields, validation, submit, fields that save as the user types                                                      | [forms](forms.md)                                                     |
| A table: columns, rows, sorting, pagination, row actions                                                                    | [tables](tables.md)                                                   |
| What a token, size or component is for; component states; new UI                                                            | [design system](design-system/index.md)                               |
| Store state, effects, cross-window events, the clock, where a file goes                                                     | [architecture](architecture.md)                                       |
| A write that a button or menu item starts, with no fields                                                                   | [forms](forms.md#submit)                                              |
| Utilities, the token stylesheet, class lookup, `cn()`                                                                       | [tailwind](tailwind.md)                                               |
| Session union, its cache, sign-in, sign-out, account changes; any single owner of a tagged-union state with a decoded cache | [session](session.md)                                                 |
| Call a server endpoint: catalog, `call`, `stream`, failures, `RemoteData`, the session token                                | [client usage](../back-end/client-usage.md)                           |
| A change that needs a server contract change                                                                                | [client usage](../back-end/client-usage.md#add-or-change-an-endpoint) |

Shared types, failures, time values and file headers: [stack](../stack.md).

## Workflow

1. Read the leaf for the touched behavior. For visual work, add the [design system](design-system/index.md) part
   that covers what you change, and [tailwind](tailwind.md) for utilities.
2. Before editing, read the nearest implementation and any kit module it uses. Follow the relevant local rules
   and briefly report what you found. Run the leaf's review checklist where it has one
   ([session](session.md#review-checklist)).
3. Compose existing kit components before introducing a new component shape.
4. Verify (below).

## Stop and ask

- **Design drift** and **new UI**: [design system](design-system/index.md#stop-and-ask).
- **Shared contracts** (tokens, kit components, API shape, data models): flag the conflict and ask before
  normalizing. For an isolated local style, follow the nearest local pattern with a scoped diff.

## Verification

- Run the app's typecheck, lint and test scripts. If one is missing, say so; don't invent one.
- Colors and other values are the theme's semantic utilities ([tailwind](tailwind.md)). Type, weight, line height,
  spacing, radius and motion match the [design system](design-system/index.md). Icons are `AppIcon` glyphs
  ([design system](design-system/foundations.md#icons)), never emoji or unicode glyphs. Company logos are SVG files.
- Forms, tables and pages use their kit pieces (`useForm` and `FormInput`, `DataTable`, `PageShell`) as their
  references say ([code locations](architecture.md#code-locations)).

## Scope

In: tokens, type, spacing, motion, window chrome, the UI kit, icons, windows, shared adapters and store factories.

Out: server logic, auth domain logic, API and data modeling, infra, illustrations, stock photography. Server work:
[server router](../back-end/index.md).
