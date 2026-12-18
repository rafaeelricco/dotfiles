---
name: deliver
description: >
  Implement a plan or clear goal, open a Ready for review PR with create-pr,
  follow it with babysit, and keep watching until it is merged or closed. With
  --auto-merge, merge it once it is green with no open findings. Use for
  /deliver.
argument-hint: "[--auto-merge] [--draft] <plan or goal>"
disable-model-invocation: true
requires: create-pr babysit verify architect
---

# Deliver

Take one task from plan to merged PR.

Skill-local files: ./references/* only.

Read `./references/flow-deliver.md` now.
Load each additional reference only when that flow names it.
