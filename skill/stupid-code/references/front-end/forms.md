# Forms

Assumes: a React app with the shared UI kit, imported as `@ui/<module>`.

A form declares its fields as `@ui/forms` config classes in `useForm`, renders each with `FormInput`, and writes
through `call` on a catalog endpoint ([client usage](../back-end/client-usage.md)) or through a store action, never a
raw `fetch`. Add no form, validation or request dependency, because `@ui/forms`, the lib's schemas
(`@lib/json/schema`) and the request module already cover them.

## Fields and validation

`useForm({ fields, validate?, derive?, onChange? })` returns `{ fields, values, onSubmit, reset }`. Each field is a
config instance, such as `new TextInput({ label, type, defaultValue })`, rendered as
`<FormInput config={fields.email} disabled={submit.isLoading} />`.

- `validate` returns each field's error message or `null`, keyed exactly to `fields`, so every message lands on its
  field. Cross-field rules (an end after its start, compared as in [time](../time.md#api)) live there too, because it
  receives every value. Omit `validate` when no field has a rule.
- Wrap the submit handler in `onSubmit`. It runs `validate` and calls the handler only when every error is `null`, so
  the handler never re-checks a field. The listener it returns is async and prevents the default submit; pass it as
  `onSubmit={(e) => void invite(e)}`, because an event prop expects a function that returns nothing.
- `values` is every field's current value (for a dirty check or a live preview), and `reset()` restores the defaults
  and clears the errors.
- `onChange(values)` runs after each edit, for a form that saves as the user types ([below](#saving-without-a-submit)).
- `derive: (values) => ({ slug: slugOf(values.title) })` fills a `TextInput` from the others on every change. The user
  can still edit the result, and `validate` checks it like any value.
- A form with one field per loaded row keys those fields by row (`` `${row.id}:active` ``) and types them as a
  template-literal record (``Record<`${string}:active`, CheckboxInput>``). `validate` names every fixed key; generated
  keys may be left out and count as `null`. A lookup by a generated key may miss, so treat it as possibly `undefined`.
- `useForm` reads `fields` once, at mount. A form or panel whose defaults come from loaded data remounts with a React
  `key` when that data reloads; never re-seed a mounted form from props.
- `FormOutputs<F>` types the values of a fields record `F`, for a helper that takes them.

## Inputs

Every config takes a `label`, a `defaultValue` of its value type and an optional `description`; most take a
`placeholder`.

| Config             | Value                     | For                                                                                                                                                                     |
| ------------------ | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TextInput`        | `string`                  | One line. `type` picks the native input (`email`, `password`, `number`, …); optional `icon` (an `IconType`), `hideLabel`, and `input` attributes such as `autoComplete` |
| `TextareaInput`    | `string`                  | Several lines; `rows` sets the starting height                                                                                                                          |
| `RichTextInput`    | `string`                  | Formatted text; `mode: "html"` keeps markup, `"text"` plain text                                                                                                        |
| `DateInput`        | `DateOnly \| null`        | A day                                                                                                                                                                   |
| `TimeInput`        | `TimeOfDay \| null`       | A time of day; `step` in seconds                                                                                                                                        |
| `CheckboxInput`    | `boolean`                 | One yes or no                                                                                                                                                           |
| `MoneyInput`       | `Money \| null`           | An amount in USD                                                                                                                                                        |
| `SelectInput<T>`   | the item's key, or `null` | A short fixed list                                                                                                                                                      |
| `ComboboxInput<T>` | the item's key, or `null` | A long list, searchable; `emptyMessage`, and `itemToString` for the text the search matches                                                                             |
| `TagsInput`        | `string[]`                | Free-form strings                                                                                                                                                       |

Selects and comboboxes take `items`, `getValue` (item key) and `getLabel`. Optional `getKey` defaults to
`getValue`. Clearing defaults on for a combobox and off for a select.

## Submit

If work must outlive the control, dispatch an action to its [longer-lived owner](../ownership.md#frontend).
For example, a background export can finish after the page closes. The following rules cover requests that
end with the control. A button or menu item with no fields follows them without `useForm`.

- Convert at submit: trim strings, map a selected key back to its item, and turn a date and a time into a `POSIX`
  ([time](../time.md)).
- The submit state is a `RemoteData<FetchError<F>, T>` cell ([client usage](../back-end/client-usage.md#ui-state)). `T`
  is `never` in a form that unmounts on success (a step change, a keyed remount), since it never sets `Ready`.
  Follow the [cleanup rules](architecture.md#architecture) so a late reply never lands on an unmounted form.
- Set `Loading()` first. Guard against a double submit: the handler returns early on `submit.isLoading`, and the
  fields and the submit button are disabled while it holds.
- Keep the error typed in the cell and turn it into text only where it renders, inline in the form
  ([client usage](../back-end/client-usage.md#failures)), in the failure banner of the
  [design system](design-system/components.md#empty-loading-error-toast).
- Several writes compose into one `Future` ([lib](../lib/async.md#future)).

```tsx
import { useEffect, useRef, useState } from "react";
import { type Cancel } from "@lib/future";
import { Failed, Loading, NotAsked, type RemoteData } from "@lib/remote-data";
import { Banner, PillButton } from "@ui/controls";
import { FormInput, TextInput, useForm } from "@ui/forms";

function InviteForm({ onInvited }: { onInvited: (email: string) => void }) {
  const [submit, setSubmit] = useState<RemoteData<FetchError<InviteFailure>, never>>(NotAsked());
  const cancel = useRef<Cancel>(() => {});
  useEffect(() => () => cancel.current(), []);

  const { fields, onSubmit } = useForm({
    fields: {
      email: new TextInput({
        label: "Email",
        hideLabel: true,
        type: "email",
        defaultValue: "",
        placeholder: "Email address",
        input: { autoComplete: "email" },
      }),
    },
    validate: values => ({
      email:
        values.email.trim() === "" ? "Enter an email address."
        : !values.email.includes("@") ? "Enter a valid email address."
        : null,
    }),
  });

  const invite = onSubmit(values => {
    if (submit.isLoading) return;
    const email = values.email.trim();
    setSubmit(Loading());
    cancel.current = call(api.inviteUser, { email }).fork(
      error => setSubmit(Failed(error)),
      () => onInvited(email),
    );
  });

  return (
    <form noValidate onSubmit={e => void invite(e)} className="flex flex-col gap-3">
      <FormInput config={fields.email} disabled={submit.isLoading} />
      {submit instanceof Failed && (
        <Banner tone="warning" title="Couldn't send the invite" messages={[fetchErrorToString(submit.error)]} />
      )}
      <PillButton title="Send invite" kind="solid" type="submit" disabled={submit.isLoading} />
    </form>
  );
}
```

## Saving without a submit

- A settings panel whose controls can't hold an invalid value (selects, toggles) may skip the form hook. It keeps the
  values in local state, derives `dirty` against the saved values, forks the save behind a
  `RemoteData<FetchError<F>, void>` cell, and on success stores the server's reply as the saved values, so the panel
  shows the server's view.
- Fields that save as the user types go through a store. A field-edit hook debounces each value into an edit action;
  the store batches the actions into one save at the version it last read and retries once on a version conflict. A
  control calls `change` on input and `flush` on blur, and never forks a request itself, which would bypass the batch
  and its version. Stored values are read back only once no typed edit is pending, so a reload never overwrites what
  the user is typing.
- An editor for one item with several values is still a form: its `onChange` sends every edit through the field-edit
  hook, the wrapper's blur calls `flush`, and it has no submit button.
