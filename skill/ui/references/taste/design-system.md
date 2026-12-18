# design-system.txt

One plain-text file a build can follow without opening the JSON: tokens, rules and component
recipes for the recorded site. Write it last in step 5, from the files already written plus
`raw/probe-*.json` and the screenshots.

Every value comes from that evidence; nothing is invented. When the evidence cannot fill a
section, drop it and name the gap in Provenance. This is inspiration, not a copy: syntax blocks
are your own minimal HTML/CSS that use the tokens, never the site's code, text or assets.

## Values

- **Dark.** Write dark values only where `raw/probe-1440-dark.json` differs from light.
  Otherwise, say in Install that the site has no dark theme.
- **Token names.** Use the site's own CSS variables when the probe shows them. Otherwise use
  semantic names (`--color-ink-60`, `--radius-card`, `--type-h1-size`).
- **Systems.** Write one system, `site`. Add a second only when the record shows a product UI
  that has its own tokens.
- **Prose.** Plain and exact, with a value in every rule.

## Shorthand

The Token reference and Install both use this shorthand:

- `--name: light | dark`: with no `|`, both themes share the value.
- `--prefix-*: k=v; k=v` expands to `--prefix-k: v` for each pair. Each pair can carry `| dark`.
- `#hex/N%` = `color-mix(in oklab, #hex N%, transparent)`.
- `fluid(Apx→Bpx)` = `clamp(Apx, calc(Apx + ((B-A)/16) * ((100vw - 375px) / 66.5625)), Bpx)`.
  This scales linearly from a 375px to a 1440px viewport. Use it only for sizes the site
  scales over that range. When the site declares its own `clamp()` over a different range,
  keep that `clamp()` as declared, and don't invent another shorthand.

## Sections, in order

1. **Front matter**, between `---` lines:
   - `name: <name>-design-system`
   - `description:` what the file is, and that it is for HTML/CSS/JSX that should look like `<name>`
   - `metadata:` with `version` and `source`, both from the capture date
   - `alwaysApply: false`
   - `applyTo: "**/*.{html,css,jsx,tsx,vue,svelte}"`
2. **`# <Name> design system reference`**: one paragraph naming the visual DNA in bold (ground,
   ink, accent, geometry, depth), then a table with the columns `System | Source | Character`.
3. **When to use this skill**: the kinds of page from `use_when`, and the words that should
   trigger it.
4. **Install**:
   1. Write every light value into `:root { color-scheme: light; ... }`.
   2. Write every value after `|` into `.dark, [data-theme="dark"] { color-scheme: dark; ... }`.
   3. Expand the shorthand.
   4. Add any `font-feature-settings` the probe shows on `:root`.
   5. Show a plain CSS `@import` and a Tailwind v4 `@import`.
5. **Usage rules**, numbered. Each rule states a concrete value:
   - the primary action's fill and label
   - the body and chrome text sizes
   - the heading weight
   - the border alphas
   - the radius for each role (pill, card, media)
   - the dark ground
   - that hover goes inside `@media (hover:hover) and (pointer:fine)`
   - `prefers-reduced-motion`
   - that new colours need both themes
   - that the token wins over prose on a value, and the prose wins on intent
6. **Stop and ask**: design drift (a value not in the tokens), and brand assets (the site's
   name, logo and imagery belong to the site).
7. **Colors**:
   - the ground and ink ladder, as a table with the columns `Step | Light | Solid | Dark | Use`
   - the brand and accent colours, and where each one appears
   - status, illustration and other hues, if the record shows any
8. **Typography**:
   - families: a table with the columns `Role | Stack | Weights | Source`
   - the scale for each role (display, h1–h3, body, small, eyebrow, mono): size, line height,
     tracking, weight, and the `fluid()` value where the size changes between 390 and 1440
9. **Layout**:
   - container max width, page padding, header height, section gap, grid columns and gap
   - a Responsive table covering Mobile (390), Desktop (1440) and Wide
10. **Elevation**: the shadow ladder in order, each step with its use. Say "flat" when it is flat.
11. **Shape**: the radius scale with each step's use, and the icon sizes.
12. **Motion**:
    - duration and easing tokens, each with its use
    - one line per `motion/<id>.json`: trigger, what moves, duration, easing
    - the reduced-motion swap
13. **Components**: one `###` block for each component the sections show (button, header,
    hero, section header, cards, footer, and others). Each block has these subsections:
    - `#### Tokens`: a table or list of the tokens it uses, and its sizes
    - `#### Syntax`: one `html` fence with a `<style>` that uses only tokens, followed by the
      markup
    - `#### Rules`: its states, focus, disabled, sizes, and what it is never used for
14. **Tailwind bridge**:
    - register `@custom-variant dark (&:where(.dark, .dark *, [data-theme="dark"], [data-theme="dark"] *));`
    - map the semantic tokens to utilities in `@theme inline reference { ... }`
    - a short Rules list: semantic utilities over raw hex; a utility with no token behind it is drift
15. **Fonts and brand**:
    - the families table with licences (a font from a `null` source is unknown)
    - a free substitute for each paid or unavailable font
    - which typographic traits carry the look (weight, tracking)
    - bring your own name, mark, imagery and copy
16. **Provenance and caveats**:
    - capture date, widths and URL
    - what was measured and what was only declared
    - the `problems` from `site.json`
    - every dropped section, with the reason
17. **Token reference**: complete and lossless. Open it with one line that restates the
    shorthand, then one `css` fence per system. Inside the fence, `//` comment lines group the
    tokens: primitives first, then semantic colours, type, space, radius, shadow and motion.
