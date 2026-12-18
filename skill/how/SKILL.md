---
name: how
description: >
  Explain how code works now: subsystem architecture, runtime flow, onboarding
  mental models, and where new code should live ("which package owns this",
  "is this the right layer"). Use for "how does X work" and walkthroughs before
  a change. Use why for motivation.
---

# How

Explore the codebase to answer "how does X work?" questions. If the scope is
ambiguous, state your interpretation and explore. The user can redirect.

1. Spawn one fresh read-only agent with a clean context, the user's question,
   and this brief:

   > You are writing an architectural explanation for a senior engineer.
   > Explore the codebase and write an explanation that a senior engineer
   > unfamiliar with this area could read and walk away with a solid mental
   > model, well enough to start working in it confidently. Cite `path:line`
   > for each claim. Do not edit files.

   Without a spawn tool, do the same exploration yourself.

2. Present its output. Light edits for clarity or for context from the
   conversation are fine. Do not substantially rewrite it.
