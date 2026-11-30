# Review

Motion diffs only; decline a general code review. When in doubt, flag: motion that runs but feels sluggish, lands from the wrong origin, fires too often, or drops frames is a regression, not a pass.

Load `laws.md` when a finding turns on a limit, and `../fluid/system.md` for a web token value. Every value you recommend comes from those or the project's own tokens; never approximate one.

Flag on sight: every row of `web.md` → Never, plus

- a pure-fade entrance with no initial transform, outside the reduced-motion variant (`laws.md` → Physicality);
- a CSS variable on a parent driving a child's transform (`web.md` → Performance);
- Motion `x` / `y` / `scale` on a version before 14.2, or layout animations (`layout`, `layoutId`) on motion that runs while the page is busy (`performance.md`);
- a uniform stagger, or a parent entrance with its children staggered too (`choreograph.md`).

Suggest fixes in this order: delete, reduce, easing, origin, interruptibility, GPU, asymmetric timing, polish, accessibility.

## Part 1 — Findings (required)

A single table, one row per issue; never a Before:/After: list.

| Before                  | After                                         | Why                                                              |
| ----------------------- | --------------------------------------------- | ---------------------------------------------------------------- |
| `transition: all 300ms` | `transition: transform 160ms var(--ease-out)` | `all` animates properties nobody chose, some of them off the GPU |

## Part 2 — Verdict (required)

Group by tier in this order, skipping empty ones: feel-breaking, missed simplifications, performance, interruptibility and timing (keyframes where a transition or spring belongs; symmetric press or hold timing), origin and cohesion (motion that doesn't match the component's personality — a crisp dashboard, a bouncier playful surface; a double-exposed crossfade a blur would bridge, `recipes.md` → Masking), accessibility.

Where feel can't be settled from the code, say so and recommend the checks in `laws.md` → Judging feel and `web.md` → Debugging.

Close with one decision:

- **Block** — anything feel-breaking; a surface animating when opened from the keyboard, or motion on a high-frequency action (`laws.md` → Gate); an entrance from zero scale or an `ease-in` on UI (`laws.md` → Physicality, Easing); a non-GPU property when a GPU one is an easy swap (`web.md` → Properties).
- **Approve** — none of the above; nothing left that should be deleted; durations and easing inside `laws.md` (web tokens: `../fluid/system.md`); interruptible where it needs to be; reduced motion respected.

Cite each finding as `file:line`.
