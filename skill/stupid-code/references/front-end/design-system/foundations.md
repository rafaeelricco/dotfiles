# Design system: foundations

Read [design system](index.md) first.

## Tokens

Utility lookup, the stylesheet rules and `cn()` (`@ui/utils`): [tailwind](../tailwind.md).

- Durations are custom properties on `:root`, not theme tokens, so use them as `duration-(--duration-fast)`.
- The inline theme block aliases these shadcn names onto the tokens:

| shadcn name                         | Token                |
| ----------------------------------- | -------------------- |
| `background` / `foreground`         | `surface` / `text`   |
| `popover`, `muted`, `input-surface` | `raised`             |
| `primary` / `primary-foreground`    | `solid` / `on-solid` |
| `secondary`                         | `raised-2`           |
| `muted-foreground`                  | `text-3`             |
| `accent`                            | `hover`              |
| `destructive`                       | `danger`             |
| `input`                             | `border-strong`      |
| `divider`                           | `border`             |

## Color

Color carries meaning, not decoration. Token roles:

- Surfaces: `surface` (window ground, list wells inside a dialog), `sidebar` (a window's sidebar), `raised` (cards,
  menus, popovers, dialogs, fields, segmented track), `raised-2` (chips, kbd, icon tiles, segmented thumb), `backdrop`
  (dialog scrim, over the window, not the screen).
- Text and icons: `text` (titles, row titles, selected labels), `text-2` (body, card descriptions, nav labels at rest,
  ghost button labels), `text-3` (captions, meta, timestamps, placeholders, group labels, decorative icons), `on-solid`
  and `on-danger` (on `solid` and `danger-solid`), `knob` (switch knob, slider thumb).
- Lines: `hairline` (dividers between rows and panes, card outlines, kbd edge), `border` (fields, banners, callouts,
  figure frames), `border-strong` (outlined pills, chips and tags, menu and dialog edges).
- Fills: `hover` (hover on ghosts, rows and icon buttons), `active` (current nav row, selected row, open chip), `solid`
  and `solid-hover` (primary pill, slider fill), `switch-on` and `switch-off` (switch track; `switch-off` is also the
  slider's rest track).
- Focus: `ring`, a 2 px outline at offset 1 px (`focus-ring`).

### Intent

Each intent has a text and icon token and a soft fill (`<intent>-soft`). Info's text token is `info-text`. Danger adds
`danger-solid`.

- `success`: live or finished status, an "Active" badge.
- `warning`: errors, such as a failure banner.
- `caution`: warnings (paused, incomplete, offline, missing access), and search hits as `<mark>` on `caution-soft` at
  radius 2.
- `info`: information banners, callouts, links.
- `danger`: a "Revoked" badge, a destructive menu item.

Words carry destructive weight, not color: `danger-solid` fills only the confirm button of a destructive dialog, and
no banner is red.

## Typography

The families are the system sans and mono stacks (`--font-sans`, `--font-mono`). Letter-spacing is always 0. Sizes are
12/18, 14/20, 16/24, 18/26, 24/28 and 28/34 (`text-title`); only small tags (11/15, `text-micro`) and avatar initials
(10/12) go below. The 18 and 26 line heights are `leading-4.5` and `leading-6.5`. Weights are 400, 500 and 600 only.

| Role                                    | Size / line height  | Weight | Color    |
| --------------------------------------- | ------------------- | ------ | -------- |
| Sign-in or welcome title, balanced wrap | 28/34               | 600    | `text`   |
| Page title                              | 24/28               | 600    | `text`   |
| Dialog title                            | 18/26               | 600    | `text`   |
| Long reading text                       | 16/24               | 400    | `text`   |
| Section, card and compact dialog title  | 16/24               | 600    | `text`   |
| Button, tab, row title, menu item       | 14/20               | 500    | `text`   |
| Body                                    | 14/20               | 400    | `text-2` |
| Banner title, strong lead-in            | 14/20               | 600    | `text`   |
| Caption, description, meta              | 12/18               | 400    | `text-3` |
| Chip label, small button                | 12/18               | 500    | `text-3` |
| Badge, group label                      | 12/18               | 600    | `text-3` |
| Paths, file names, counts, timers       | 12/18 mono          | 400    | `text-2` |
| Code block                              | 12/18 or 14/20 mono | 400    | `text`   |

- Use mono for anything a reader may copy or compare character by character (IDs, URLs, ISO timestamps, raw enum
  values, hashes, codes); prose stays sans.
- Group labels are sentence case, never uppercase.
- Truncate a long single line with an ellipsis, and clamp excerpts to two lines. Duration labels use tabular numbers.
- Long user text uses `white-space: pre-wrap` and `text-wrap: pretty`; long tokens break with
  `overflow-wrap: anywhere`.

## Layout and shape

- There is no spacing token: use the 4 px scale at steps 2, 4, 6, 8, 10, 12, 16, 20, 24 and 32; 6 and 8 are the
  usual gaps.
- Borders are 0.5 px (`--spacing-hair`, `border-hair`).
- Scroll inside the region that needs it: native overflow on a constrained region, `ScrollArea` (`@ui/scroll-area`)
  inside shared UI such as a select or `FluidMenu`.
- Radii: 4 for chips, badges, tags, kbd and skeleton bars; 8 (`rounded-field`) for fields, rows, ghost and icon
  buttons, banners, tiles, tooltips and cards in a page; 14 for menus; 16 for windows and dialogs (`rounded-window`)
  and popovers (`rounded-menu`); full for pills, the segmented control, switches and avatars.
- Nested corners are concentric: the outer radius is the inner radius plus the padding between them, so a menu of 8 px
  rows at padding 6 is 14.

### Window chrome

- The title bar is 44 px. The shell's window controls overlay the content, which runs full size under them.
  `--spacing-title-inset` (11.5 px) aligns the window title.
- The sidebar is 220 px on `sidebar`, with a right hairline, padding 44 8 8 so its rows clear the title bar, and rows
  2 apart. Group labels are 12/18 500 `text-3`, padding 16 10 4.
- The account footer is pinned at the bottom (`margin-top: auto`), with a top hairline and padding-top 8; its row is
  44 high with a 24 px avatar.

## Elevation

Depth is a light edge (`inset 0 0 1px` at 20 %) plus one soft dark drop.

- `shadow-window` (windows, dialogs): the edge and `0 16px 32px -8px` at 19 %.
- `shadow-menu` (menus, popovers, tooltips, toasts): the edge and `0 8px 16px -4px` at 12 %.
- `shadow-segment` (segmented thumb, slider thumb): `0 1px 4px -1px` at 20 %, with no edge.

Overlays (menus, popovers, dialogs, tooltips, selects) use `z-50`; local stacking stays within `z-1` to `z-20`. There
are no z-index tokens.

## Motion

| Duration                   | Value  | Use                              |
| -------------------------- | ------ | -------------------------------- |
| `--duration-hover`         | 80 ms  | Background and color on hover    |
| `--duration-fast`          | 118 ms | Press-in, menu in                |
| `--duration-moderate`      | 236 ms | Switch knob, segmented thumb     |
| `--duration-slow`          | 332 ms | Dialog in, view transitions      |
| `--duration-slow-exit`     | 160 ms | Dialog out, view-transition exit |
| `--duration-press-release` | 180 ms | Press release                    |
| `--duration-spin`          | 900 ms | Spinner                          |

- `--ease-spring-fast` is a critically damped spring that ends at 1; `--ease-spring-moderate` is the same curve.
- `--ease-spring-slow` is a spring that overshoots to 1.003, for dialogs and view transitions.
- `--ease-decelerate`, `cubic-bezier(0.23, 1, 0.32, 1)`, is for exits, releases and glides.
- `--ease-standard`, `cubic-bezier(0.25, 0.1, 0.25, 1)`, is for color.
- `press`: `scale(0.97)` while active, in fast and spring-fast; the release runs in press-release and decelerate.
- A region that swaps content inside a window goes through `glide()` from `@ui/motion`: a view transition, skipped
  after keyboard input.
- Reduced motion drops scale and slide and keeps opacity and color: press doesn't scale, menus and dialogs only fade,
  view transitions keep only opacity, the spinner and pulses stop, and shimmer becomes plain `text-2`.

## Interaction states

- Hover goes through the `hover:` variant, which applies to fine pointers only. Keyboard focus uses `focus-ring`.
- Disabled is lowered opacity (40 %, or 50 % on fields and the copied shadcn primitives) with the default cursor,
  never a color change.

## Icons

- Pass a Phosphor `*Icon` export (`HouseIcon`, not the deprecated `House`) to `AppIcon` from `@ui/icon`. A prop that
  takes an icon is typed `IconType`, so props and lists carry icons as data.
- `AppIcon` sets the one weight, Light; never pass `weight`. It hides an icon from screen readers unless it has an
  `aria-label`.
- Reuse the glyph the app already uses for a meaning before adding another, so one action looks the same everywhere.
- Import each glyph from its own file (`import { HouseIcon } from "@phosphor-icons/react/dist/csr/House"`) and the
  types from `@phosphor-icons/react/lib`: the package root loads every icon's typings, which exhausts the lint's memory
  in CI.
- A right-hand sidebar toggle uses `SidebarRightIcon` from `@ui/icon`, because Phosphor draws the sidebar glyph's panel
  on the left.
- Icons use `currentColor`: decorative icons are `text-3`, status icons take their intent color, and icons on `solid`
  are `on-solid`.
- Sizes: 14 for inline chevrons and meta, 16 by default in 28 px controls, 18 in pills, rows and tiles.
- A company logo shows bare at 20 px in a row, or in a 32–40 px tile at radius 8 with a 0.5 px `border` outline.
