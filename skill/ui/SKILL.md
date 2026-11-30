---
name: ui
description: "Motion and UI craft. Use when adding, reviewing, auditing, choreographing, trimming, or speeding up motion in web, video, or Expo; building gestures or a mobile-native web feel; building, polishing, or stress-testing UI components; building a landing page; picking a UI library or setting up Sonner; recording a website's look to reuse it; saving design corrections as rules; writing Swift; or on /ui."
argument-hint: "[build|review|audit|hunt|prototype|lib|vocab|choreograph|gesture|apple|perf|trim|compose|style|shape|polish|break|mobile|learn|adopt|page|record|expo|swift]"
---

# UI

Two halves: **motion** is the laws of movement in any medium; **fluid** is the
web UI system (tokens, patterns, component behavior) that obeys them.

Match the ask. Load each requested job's reference when that job begins, and
run explicitly requested jobs in order, keeping each job's scope and gates.

| Signal                                                  | Job           | Read                                          |
| ------------------------------------------------------- | ------------- | --------------------------------------------- |
| animate, add motion, transition, feel alive             | `build`       | `references/motion/build.md`                  |
| review this animation / motion diff                     | `review`      | `references/motion/review.md`                 |
| audit / improve the motion, roadmap                     | `audit`       | `references/motion/audit.md`                  |
| what could animate                                      | `hunt`        | `references/motion/hunt.md`                   |
| variants, picker, riff, keep this one                   | `prototype`   | `references/motion/prototype.md`              |
| toasts, dnd, charts, which library                      | `lib`         | `references/motion/libraries.md`              |
| what's it called when…                                  | `vocab`       | `references/motion/vocabulary.md`             |
| several elements moving together, sequence, orchestrate | `choreograph` | `references/motion/choreograph.md`            |
| drag, swipe, sheet, fling                               | `gesture`     | `references/motion/gestures.md`               |
| Apple feel, fluid physical interface                    | `apple`       | `references/motion/apple.md`                  |
| janky, dropped frames, 60fps                            | `perf`        | `references/motion/performance.md`            |
| too much motion, remove animations                      | `trim`        | `references/motion/trim.md`                   |
| build or restyle a component, list, menu, dialog, shell | `compose`     | `references/fluid/components.md`              |
| hover, press, selection, surfaces, sizes, type          | `style`       | `references/fluid/patterns.md`                |
| radius, corners, nested surfaces, audit the corners     | `shape`       | `references/fluid/shape.md`                   |
| polish, design-engineering critique of a component      | `polish`      | `references/fluid/polish.md`                  |
| stress-test, worst case, break this UI                  | `break`       | `references/fluid/break.md`                   |
| feel native on a phone, iOS-like web app                | `mobile`      | `references/fluid/mobile.md`                  |
| save my corrections, learn my taste, make it a rule     | `learn`       | `references/fluid/learn.md`                   |
| set up the system in a project                          | `adopt`       | `references/fluid/adopt.md`                   |
| landing page, marketing, company or product site        | `page`        | `references/page.md`                          |
| follow this site's look, record it, list saved tastes   | `record`      | invoke the `taste` skill (only `ui` calls it) |
| Expo, React Native animation, haptics                   | `expo`        | `references/native/expo.md`                   |
| write or review Swift                                   | `swift`       | `references/native/swift.md`                  |

No row fits → ask which. One ambiguous request → the job they led with; both
asked → both, in order. `build` adds motion to something that exists;
`compose` makes the thing; `page` makes a whole marketing page; `record` hands a
reference site to `taste`, which saves it to its catalog. A brief that names a site
to follow runs `record` before the job that builds. `learn` records your taste from
corrections, `record` a site's. `break` and `learn` report and propose, and change
code only when asked.

Building something new: `prototype` → `build` → `break` → `review` → `learn`.

## Values

Highest wins:

1. `references/motion/laws.md` — limits for any medium. Never overridden.
2. The project's own tokens and the `## Rules` in its `.agents/ui.md` (`learn` writes them). A taste applied to the project is these (`taste` → `references/apply.md`).
3. `references/fluid/system.md` — default web UI tokens.

Geometry is not a token: project radii set the outermost surface, and every
rounded surface nested inside it follows `system.md` → Surfaces (concentric
corners), whatever radius the project assigns that component on its own.

A job that needs a number loads `references/motion/laws.md`; web work (a browser UI) other than
`page` also loads `references/motion/web.md` and `references/fluid/system.md`. A `build` that
matches a recipe (button press, popover and dropdown, tooltip, modal, toast, drawer, accordion,
tab indicator, group stagger, hold-to-confirm, scroll reveal, gesture physics,
drag to dismiss, crossfade mask, programmatic WAAPI) also loads `references/motion/recipes.md`; `prototype` loads
`references/motion/picker.md`; `audit` writing a plan loads
`references/motion/plan.md`; `choreograph` loads `references/motion/choreograph-recipes.md`;
`break` loads `references/fluid/break-catalog.md`; `lib` on Sonner loads
`references/motion/sonner.md`; `expo` loads `references/native/expo-recipes.md`. `expo` and
`swift` skip `web.md` and `system.md`. `compose` and `style` start from `assets/`
(copy, then adapt), and in a project with no `.agents/ui.md` they run `adopt`
first, except under `page`. Both finish with the `shape` check on what they touched.
