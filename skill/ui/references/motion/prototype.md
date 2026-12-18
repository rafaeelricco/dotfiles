# Prototype

Diverge. Every variant is a direction you could ship, set apart along one named axis, and each meets `laws.md` and `../fluid/system.md`.

This job does not review (`review`), audit (`audit`), or choose libraries (`lib`).

1. **No production code while exploring.** Work on an isolated surface, and integrate only the winner, in Phase 6.
2. **Name the axis** — layout, density, personality, motion, or interaction — before building.
3. **Every variant works** — genuine interactions and motion, with copy that fits the product; no lorem ipsum, no dead controls.
4. **The picker is chrome.** Copy `picker.md` as written and never restyle it.
5. **Delete the surface** once a variant is promoted, unless told to keep it.

## Phase 1 — Scope

Pick a single thing to explore. If the brief is a "dashboard", choose its highest-leverage piece, say which one, and defer the rest. Then restate the ask: what, where, and the must-do.

## Phase 2 — Recon

Read the stack (framework, styling, motion library), tokens, personality, and surrounding context (background, neighbors, sizes). Variants are built from the product's own tokens; sharing them is not convergence. Personality bounds how far the boldest variant may go.

With no project, use a standalone HTML file and restrained defaults: neutral grays, one accent, the system font.

## Phase 3 — Directions

Three variants by default; up to five when asked or the space is genuinely wide. Label each by its axis position (say "Quiet", "Editorial", "Playful"), never A/B/C. Two variants that vary only in accent color or copy count as one direction: replace one with a different layout, interaction model, or motion story. Directions should be deliberate rather than defaults: unless the product already uses these, avoid pill-shaped buttons, monospace labels, numbered "01/02/03" section labels, italic accent words in headlines, and a cream background.

Complete once every variant carries a name and an axis, with no two at the same axis position.

## Phase 4 — Harness

- With a dev server, use one file per variant and a small picker on an isolated `/prototypes/<slug>` route that nothing in production imports.
- Otherwise, inline the picker and all variants in one self-contained HTML file.

Load `picker.md` now and build precisely what it specifies. Show a single variant at a time, at full size, in the real context: a toast gets a page behind it, a card its siblings, a button its form. Never side-by-side thumbnails; they distort spacing and scale. Switching is instant and unanimated, since it happens 100+ times a session.

## Phase 5 — Hand off

Switch through every variant: each renders, every interaction responds, the console stays clean. With browser tooling, screenshot each. Then stop and present:

| #   | Variant | Axis | Best when | Tradeoff |
| --- | ------- | ---- | --------- | -------- |

Give the URL or file path and the keys for switching. The decision belongs to the user.

Sell each variant honestly: one line on when it wins, one on what it costs. Never pre-pick a favorite in the table; asked for one, answer from the product's personality and frequency of use, not looks alone. Two variants converged while building → cut one and say so; two real directions beat three padded ones.

## Phase 6 — Promote

Integrate the chosen variant on the project's own conventions (file layout, naming, tokens) and delete the surface. Done when the winner works in its production location, the project's checks pass, and nothing imports from the surface. If they want another round, keep the harness and rerun Phase 3 around the direction they leaned toward.

| Invocation                         | Behavior                                |
| ---------------------------------- | --------------------------------------- |
| `<description>`                    | full run: 3 variants, picker, then wait |
| `<description> x5`                 | same, with that many variants (max 5)   |
| `riff <variant>`                   | a fresh set built around that direction |
| `keep <variant>`                   | promote it and delete the surface       |
| `keep <variant>, leave the picker` | promote it and keep the surface         |
