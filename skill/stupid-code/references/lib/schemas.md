# Shared library: decoders, encoders, schemas

## Decoders, encoders, schemas

- **Decoder** (`import * as Decoder from "@lib/json/decoder"`) for external data at the [edge](../edge.md), database
  driver rows included. `Decoder.decode(input, decoder)` returns `Result<string, T>`. Never call `JSON.parse`
  yourself: `Decoder.stringified(inner)` turns a syntax error into a `Failure`. `Decoder.object` reads named fields,
  `Decoder.objectMap` dynamic keys, `Decoder.oneOf` with `Decoder.stringLiteral` tagged input, and `.chain` lets a
  version or tag decide how to read the rest. Derive types with `Decoder.Infer`.
- **Encoder** (`import * as E from "@lib/json/encoder"`). An encoder is a description: call `.run(value)`. `E.object`
  writes structured output, `.rmap` projects the input (`E.string.rmap((id: Id<"User">) => id.value)`), `E.oneOf`
  picks an encoder per value, and `E.both` merges two objects. Inside `E.object`, `E.optional` omits an `undefined`
  field. `E.maybe` writes a `{ just }` / `{ nothing: {} }` envelope, so use it only when the format calls for one.
- **Schema** (`import * as s from "@lib/json/schema"`) for a shape that is both read and written:
  `s.decode(schema, input)` and `s.encode(schema, value)`, `s.Infer` when the schema owns the type,
  `.dimap(decode, encode)` between wire and domain values, and `s.discriminatedUnion` with `s.variant` for tagged
  shapes. A class keeps its schema as its `static schema`:

  ```ts
  class User {
    static schema: s.Schema<User> = s.object({ id: Id.schema<"User">(), name: s.string }).dimap(
      ({ id, name }) => new User(id, name),
      user => ({ id: user.id, name: user.name }),
    );

    readonly id: Id<"User">;
    readonly name: string;

    constructor(id: Id<"User">, name: string) {
      this.id = id;
      this.name = name;
    }
  }
  ```

Match each field to its wire meaning:

| Field                                    | Schema                      | Decoder                       |
| ---------------------------------------- | --------------------------- | ----------------------------- |
| Key may be missing                       | `s.optional(x)`             | `Decoder.optional(x)`         |
| Key present, value may be `null`         | `s.nullable(x)`             | `Decoder.nullable(x)`         |
| Missing key means `Nothing()`            | `s.optionalMaybe(x)`        | `Decoder.optionalMaybe(x)`    |
| Missing or `null`, same meaning          | `s.optionalNullable(x)`     | `Decoder.optionalNullable(x)` |
| Missing and `null` mean different things | `s.optional(s.nullable(x))` | —                             |

`s.optionalMaybe(x)` writes the bare value for `Just` and omits the key for `Nothing`. `s.optionalNullable(x)` reads
both cases as `null` and omits the key when writing `null`. Never `s.optional(s.maybe(x))`: a missing key surfaces as
`undefined` beside `Nothing`.
