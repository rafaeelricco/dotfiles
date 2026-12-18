# Design system: components

Read [design system](index.md) first.

## Components

A component comes from `@ui/controls` unless another module is named.

### Control sizes

| Height | Controls                                                                                           |
| ------ | -------------------------------------------------------------------------------------------------- |
| 20     | `Keycaps`, inline pills                                                                            |
| 22     | Badges, `Chip`, tags                                                                               |
| 28     | `GhostButton`, `IconButton` in a bar, filled `MenuField`                                           |
| 32     | `PillButton`, menu items, `Segmented` options, nav rows                                            |
| 36     | Fields, `MenuField`, `MenuPill`, `Segmented` track, `IconButton`; minimum for list rows and toasts |
| 44     | Disclosure row                                                                                     |

### Buttons

```tsx
import { GhostButton, IconButton, PillButton } from "@ui/controls"

<PillButton kind="solid" title="Place order" icon={CheckIcon} onClick={placeOrder} />
<PillButton title="Cancel" onClick={close} />
<GhostButton title="Back" icon={ArrowLeftIcon} onClick={back} />
<IconButton icon={GearIcon} label="Settings" size={28} radius={9999} onClick={openSettings} />
```

- **`PillButton`**: full radius, padding x 18, 14/20 500, icon 18, `press`, `focus-ring`. Its `kind`:
  - `solid`: `solid` fill, `on-solid` label, hover `solid-hover`. The one primary action on a surface.
  - `outlined` (default): transparent, 0.5 px `border-strong`, hover `hover`. Secondary actions.
  - `plain`: transparent, no border. Tertiary actions ("Clear", "Dismiss").
  - `danger`: `danger-solid` fill, `on-danger` label. A destructive dialog's confirm only.
- **`GhostButton`**: radius 8, padding 12 (10 on the icon's side, where the glyph's own air makes up the rest), 14/20
  500 `text-2`, icon 16, hover `hover`. A tertiary action, such as Back, Skip or Refresh. A trailing icon is
  `flex-row-reverse` with the padding swapped (`pl-3 pr-2.5`). Next to text, pull it flush by its padding on that side:
  `-ml-3` where that side is the label, `-ml-2.5` where it is the icon.
- **`IconButton`**: square, `size` 36 and `radius` 8 by default, icon 18 at 36 px and 16 below, `active` fill when
  `active`. Its `label` is required and becomes the accessible name.
- **`CopyButton`**: a ghost that confirms with a check for 1600 ms.
- An icon-only button has no visible name, so it always has a `label` and a `Tooltip` (`@ui/tooltip`) with the label
  and its shortcut.
- A primary action that waits for the user to act is an outlined, dimmed pill that states the instruction, and turns
  solid once the step is done.

### Rows

- **Nav row**: padding 0 10, gap 10, radius 8, 14/20, icon 18. At rest the label is `text-2` 400 and the icon
  `text-3`, with no fill. Hover adds the `hover` fill and a `text` label. The current page (`aria-current="page"`) has
  the `active` fill, a `text` label and icon, and weight 500. Keyboard focus is a 2 px inset ring, shown only after
  keyboard input.
- **List row**: padding 8 12, radius 8, title 14/20 `text`, meta 12/18 `text-3`; selected (`aria-current`) is
  `active`. Group labels have padding 12 12 4.
- One `hover` fill glides between rows after the pointer, in fast.
- A row that offers to set something up is the same row with a dashed 0.5 px `border-strong` edge and no fill.
- A list footer note is 12/18 `text-3` with a 16 px icon.
- **Setting row**: flat under its section header, with no card; padding 12 0, gap 12, a hairline above each row after
  the first; a 32 px `raised-2` tile with a `text-2` icon, a 14/20 500 title, a 12/18 `text-3` description, and
  trailing controls that don't shrink.
- **Settings page**: padding 16 56 32, sections 24 apart, each a column (gap 4) under a 16/24 600 title and a 12/18
  `text-3` subtitle; a footer of ghost buttons pinned at the bottom under a hairline, padding-top 20; account data
  alone sits in 8 px `raised` cards with `border`.
- A live list follows its newest item until the reader scrolls up (`useTail` from `@ui/follow-bottom`). Then
  `JumpToLatest` (`@ui/jump-to-latest`), a 28 px round button (arrow down, `raised-2`, `shadow-menu`) 8 px above the
  bottom edge, returns to the newest item.
- **Disclosure**: a full-width ghost row with padding 0 8, gap 8, radius 8, 14/20 500, a right summary in 12/18
  `text-3`, and a 16 px chevron that turns 90° when open. It sets `aria-expanded`. A hairline sits 12 px above it.

### Choice controls

- **`Segmented`** takes `options`, `value`, `onChange`, `label`, `render` and an optional `width`. It is for 2–4
  exclusive choices, such as tabs inside a detail pane: a full-radius `raised` track with padding 2 and gap 2, and
  equal-width full-radius options at 14/20 500. The selected option sits on a sliding `raised-2` thumb with
  `shadow-segment` and a `text` label; the others are `text-2` with a ghost hover. The thumb moves in moderate and
  spring-moderate.
- **`Switch`** takes `on`, `onChange`, `label` and `disabled`: a 44 × 36 full-radius hit area, a 32 × 19 full-radius
  track in `switch-on` or `switch-off`, and a 13 px `knob` inset 3 px that travels 13 px in moderate and
  spring-moderate. It is `role="switch"` with `aria-checked`.
- **`Slider`** takes `label`, `value`, `min`, `max` and `onChange`: a native range with a 4 px track (`solid` fill over
  `switch-off`) and a 16 px `knob` thumb with `shadow-segment`. Its value sits beside it in mono 12/18 `text-2`,
  min-width 36, right aligned ("70%").

### Fields

- **Field** (`fieldClass`, which `Input` from `@ui/input` and `Textarea` from `@ui/textarea` apply): transparent,
  0.5 px `border`, radius 8, padding x 12, 14/20, placeholder `text-3`, a 2 px `ring` outline on focus, a `danger`
  border when invalid. On a card it sits on `raised`; a textarea in a dialog sits on `surface` with `border-strong`.
- **Search field**: radius 8 on `raised` with `border`, a leading 16–18 px search icon in `text-3`, and, once filled,
  a 24 × 24 clear button at radius 6.
- **`MenuField`** (`@ui/menu-field`), a select-like trigger, takes `label`, `options` (each a `value` and a `title`),
  `value`, `onChange` and `appearance`: `filled` on `raised-2`, or `outline` (default) like a field. It ends in a 16 px
  chevron in `text-3`.
- **`MenuPill`** (`@ui/menu-pill`), a choice in a toolbar or header row, opens its `rows` in a `FluidMenu`: full
  radius, 0.5 px `border-strong`, 14/20 500, an optional leading `icon`, a trailing 16 px chevron in `text-3`.

### Menus and popovers

- **`FluidMenu`** (`@ui/fluid-menu`) takes `anchor`, `rows`, `width`, `edge`, `opens` and `onClose`. Its surface:
  radius 14, 0.5 px `border-strong`, `raised`, `shadow-menu`, padding 6, `z-50`. 240 wide for row actions; pickers run
  280–360.
- Its rows are `MenuRow` values: a `header` (12/18 `text-3`, padding 4 10), a `separator` (0.5 px `hairline`, margin
  3 0), and an `item` (padding 0 10, gap 6, radius 8, 14/20, icon 16). A `checked` item shows a 16 px check and the
  `active` fill. A `destructive` item's label is `danger`. A `hint` holds a short trailing detail that never wraps
  (shortcut keycaps, a count). A `label` is a tag right after the title ("Recommended"): 18 high, 11/15 600, `text-2`
  on `raised-2`, radius 4.
- A menu opens with `menu-in` (a fade and a scale from 0.95), in fast and spring-fast, from its anchor's corner. Opened from the
  keyboard (`fromKeyboard()` from `@ui/motion`), it appears without motion.
- **Popover**: a `dialog` element on the menu surface at radius 16, 280–340 wide, padding 12, gap 8.

### Tooltip and kbd

- **`Tooltip`** (`@ui/tooltip`): a solid chip (`solid`, `on-solid`), 12/18 500, radius 8, after a 200 ms delay, 8 px
  from its anchor.
- **`Keycaps`** (`@ui/action-pill`) draws a row of kbd: min-width 20, padding 0 4, `raised-2`, a 0.5 px `hairline`
  edge with a 1 px `border` lower lip, radius 4, 12/18 `text-2`, keys 2 px apart. `keycapFont` picks the family: a row
  of glyph caps (⌥↩) is mono; a row with any word cap ("Alt", "Enter", "esc") is sans, as platforms that spell keys
  out draw them.

### Dialog

- **`FluidDialog`** (`@ui/fluid-dialog`) takes `onDismiss` and a `dialog`: a `DialogModel` (`title`, `message`,
  `bullets`, `cancel`, `confirm`, `kind`, `action`), or `null` when closed. `FluidDialogFrame` puts custom content,
  such as a form, on the same surface.
- A `backdrop` scrim covers the window. The dialog is 380 wide, radius 16, 0.5 px `border-strong`, `raised`, padding
  20, `shadow-window`. Body 14/20 `text-2`; bullets 14/20 with 18 px `text-3` icons.
- Buttons sit right aligned, gap 8: Cancel (outlined), then the confirm. Cancel gets initial focus. A destructive
  confirm is the danger pill, and its label names what it removes.
- It enters with `fade-in` and `dialog-in` (a scale from 0.96) in slow and spring-slow, and leaves with `dialog-out`
  (a scale to 0.98) in slow-exit and decelerate.

### Banner

- `Banner` takes `tone`, `title`, `messages`, `icon` and `children` (its actions). Its tone is `warning`, `caution` or
  `info`, with no danger tone, so a red banner can't be written ([intent](foundations.md#intent)).
- Radius 8, 0.5 px `border`, padding 12, gap 8, an 18 px icon 1 px down, title 14/20 600, body 14/20 `text-2`, and
  actions in a row under the text (gap 8, margin-top 4).
- `warning` is `warning-soft` with a `warning` icon and `role="alert"`; `caution` and `info` are `role="status"`.

### Badge, chip, tag

- **Status badge**: padding 0 6, radius 4, 12/18 600, an intent's soft fill and text ("Active" in success, "Revoked"
  in danger).
- **Neutral chip** (`Chip`): the same box on `raised-2` in `text` ("Draft", "Done").
- **Outline tag**: the same box, transparent, with a 0.5 px `border-strong` edge, in `text-2` ("Default").
- **Inline pill** inside text, for a reference or a step: padding 0 6, radius 4, `raised-2`, 12/18 `text-2`.

### Empty, loading, error, toast

- **Empty**: centered, a 20 px `text-3` icon, a 16/24 600 title, and a 14/20 `text-2` body at max-width 360.
- **Loading**: a `Spinner` (`animate-spin`) and a sentence, or skeleton bars (12 high, radius 4, `raised-2`, pulsing
  to 40 %). Never show a made-up percentage. Streaming text is `shimmer-text` (a 1.5 s cycle), with a visually hidden
  status.
- **Error**: name what failed and offer a way out, in the banner of its [intent](foundations.md#intent). Only what depends on the
  failed part is disabled, and the reason is visible.
- **Toast**: padding 8 12, radius 8, `raised-2`, `shadow-menu`, 14/20, an 18 px `success` check, `aria-live="polite"`,
  hidden after 4 s.
