---
name: why
description: >
  Explain why code is shaped the way it is: design rationale, why Y was picked,
  where a number or threshold came from, regressions and postmortems. Returns a
  cited read on decisions and tradeoffs. Use how for runtime behavior.
---

# Why

Answer from the record, not the code. Find the commits and PR discussions that
introduced the target and each later change (`git log -S`, `git log -L`,
`git blame`, then `gh pr view` with comments for each PR they point to). Read
issues, docs, and chat links they cite when the trail is thin.

Cite what the authors wrote. Mark your own inferences as inferences. Say what
the record does not answer.
