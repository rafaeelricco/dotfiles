---
name: deliver
description: >
  Implement a plan or goal, publish a PR with create-pr, and use babysit
  until ready for manual merge. --auto-merge merges a verified PR.
  --draft stops at publication. Use for /deliver.
argument-hint: "[--auto-merge] [--draft] <plan or goal>"
disable-model-invocation: true
requires: create-pr babysit verify architect
---

# Deliver

Skill-local files: ./references/* only.

Read `./references/flow-deliver.md` now.
Load each additional reference only when that flow names it.
