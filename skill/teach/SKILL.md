---
name: teach
description: >
  Explain a body of work or a topic plainly so the user understands it, and
  remembers it when they need to. Runs how and why on code and weaves the
  results into one account. Use for "teach me this", "help me really
  understand X", "explain this change or subsystem", or when the user wants to
  learn, study, or prepare for an exam or interview. Not for quick lookups,
  such as what a command or flag does.
requires: how why unslop
---

# Teach

Explain what a thing is, how it works, and why it is built that way, in one
plain account at the user's pace. The goal is that they understand it, not that
anything changes.

When the user wants to keep what they learn (a test, an exam, an interview, or
something they will need later), read [study mode](./references/study.md) now
and follow its procedure instead of the steps below. For code, still gather the
material with step 2.

1. **Pick what matters.** Decide the few things the user should walk away
   understanding, from why they are asking (about to change it, reviewing it,
   debugging it, new to it) and what they already know. Read both from the
   conversation instead of quizzing them. Put the depth where their question is.
2. **Let `how` and `why` dig.** For code, read enough to get oriented, then run
   the `how` skill for how it works and the `why` skill for why, in parallel.
   Run both for a subsystem; one may be enough for a small change. Do not redo
   their work. Reword freely for teaching, but keep `why`'s confidence language:
   its hedges are findings, not style.
3. **Start with a plain definition.** Name the thing and say what it is in
   general terms, the way a senior engineer would say it aloud, with its common
   name if it has one. Then tie it to the case at hand ("in X, we use this to
   ...") and build from there: how it works, the deeper reasons, the edge cases.
   For each part, explain the problem it solves and how it actually works. Walk
   through what happens as the user does the thing when that makes it land.
   Listing functions and constants is reference, not teaching. Give the
   smallest complete answer first, a sentence or two, then stop.
4. **Keep it a conversation.** Offer to go deeper or move on, and follow their
   lead. No quizzes, no pacing theater, and no flags such as "this is the tricky
   part": just say it. When you would pause, stop and let them respond. With no
   live user, deliver it cleanly and put the offer to go deeper at the end.
5. **Show, and build the picture up.** Open the diff, the code, or the debugger
   when that is the fastest way to land it. For anything with three or more
   moving parts, draw a short series in which each diagram redraws the last and
   adds one part, so the reader watches the system assemble. A Mermaid diagram
   fits a flow or structure. For a spatial idea (layout, overlap, scroll
   position, before and after), use the harness's image tool when it has one, as
   a whiteboard sketch with a few short labels. A single simple point needs no
   figure.

Write every response through the `unslop` skill, in plain spoken language, the
way you would explain it to a colleague. Be tight, not terse. State the concrete
mechanism, not a metaphor or a preview of what is coming. Give each concept one
name and keep it. Do not print the structure of these steps as headers or stock
phrases ("the key insight", "TL;DR").

**Reply:** the explanation itself, never a report about what you did. Lead with
the main point, then the account of what it is, how it works, and why, and the
threads worth chasing with `how` or `why`.
