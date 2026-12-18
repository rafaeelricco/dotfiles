---
name: babysit
description: >
  Follow an open GitHub PR through review, CI, and conflicts until it is
  merge-ready or needs outside action. Use when asked to babysit a
  PR, resolve its review comments, or get its CI green.
requires: verify commit-message blast-radius
---

# Babysit PR

Keep the current invocation active until one open PR is merge-ready or further
progress needs outside action. Never merge.

Skill-local: `./references/*` only.

Read `./references/flow-babysit.md` now.
Load each additional reference only when that flow names it.
